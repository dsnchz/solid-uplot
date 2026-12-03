/// <reference types="bun" />
/**
 * Writes the JSR package to `dist/jsr`: the compiled client build, typed through
 * `@ts-self-types`.
 *
 * JSR does not compile Solid's JSX. Publishing source left JSR's npm-compat installs with raw
 * `.tsx` and unresolvable `npm:` imports, so JSR gets the same JS as npm instead.
 *
 * JSR resolves declaration imports literally: no `.js` → `.d.ts` mapping, no extensionless or
 * directory imports as in TypeScript. So relative specifiers in the copied `.d.ts` files are
 * rewritten to the `.d.ts` files TypeScript resolves them to. Any relative declaration import
 * that does not land on a copied `.d.ts` fails the build: JSR would otherwise publish types it
 * never checked.
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, posix } from "node:path";

const DIST = "dist";
const OUT = `${DIST}/jsr`;

/** Entry module → its declaration file, both relative to `dist`. Keep in sync with jsr.json. */
const ENTRIES: Readonly<Record<string, string>> = {
  "index.js": "index.d.ts",
  "plugins.js": "plugins/index.d.ts",
  "utils.js": "utils/index.d.ts",
};

const RELATIVE_SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.\.?\/[^"']+)\2/g;

const relativeTo = (fromFile: string, toFile: string) => {
  const path = posix.relative(posix.dirname(fromFile), toFile);
  return path.startsWith(".") ? path : `./${path}`;
};

const files = (await readdir(DIST, { recursive: true }))
  .map((file) => file.split("\\").join("/"))
  .filter((file) => !file.startsWith("jsr/") && !file.startsWith("source/"));
const declarations = new Set(files.filter((file) => file.endsWith(".d.ts")));
const modules = files.filter((file) => file.endsWith(".js"));

for (const [entry, types] of Object.entries(ENTRIES)) {
  if (!modules.includes(entry)) throw new Error(`build-jsr: missing entry ${DIST}/${entry}`);
  if (!declarations.has(types)) throw new Error(`build-jsr: missing types ${DIST}/${types}`);
}

await rm(OUT, { recursive: true, force: true });

const write = async (file: string, content: string) => {
  await mkdir(dirname(`${OUT}/${file}`), { recursive: true });
  await writeFile(`${OUT}/${file}`, content);
};

for (const file of modules) {
  const code = await readFile(`${DIST}/${file}`, "utf8");
  const types = ENTRIES[file];
  await write(
    file,
    types === undefined ? code : `// @ts-self-types="${relativeTo(file, types)}"\n${code}`,
  );
}

/** The `.d.ts` TypeScript resolves a relative declaration import to, relative to `dist`. */
const resolveDeclaration = (file: string, specifier: string) => {
  const path = posix.join(posix.dirname(file), specifier);
  const candidates = /\.[jt]sx?$/.test(path)
    ? [path.replace(/\.[jt]sx?$/, ".d.ts")]
    : [`${path}.d.ts`, `${path}/index.d.ts`];
  const resolved = candidates.find((candidate) => declarations.has(candidate));
  if (resolved === undefined) {
    throw new Error(`build-jsr: ${DIST}/${file} imports "${specifier}", no declaration for it`);
  }
  return resolved;
};

for (const file of declarations) {
  const code = await readFile(`${DIST}/${file}`, "utf8");
  const rewritten = code.replace(
    RELATIVE_SPECIFIER,
    (_match, prefix: string, quote: string, specifier: string) =>
      `${prefix}${quote}${relativeTo(file, resolveDeclaration(file, specifier))}${quote}`,
  );
  await write(file, rewritten);
}

console.log(`build-jsr: ${modules.length} modules, ${declarations.size} declarations → ${OUT}`);
