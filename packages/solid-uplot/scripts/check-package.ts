/**
 * Checks the package as consumers receive it: packs it, installs the tarball into a temporary
 * consumer project, and
 *
 * - type-checks imports of every entry with `skipLibCheck: false`, under `bundler` and
 *   `nodenext` resolution. The repo's own tsconfig skips lib checks, which once hid a
 *   declaration import that resolved to a JS file and typed `OnCursorMoveParams` as `any`;
 * - checks every relative import in `dist/source` (the `solid` condition) names an existing
 *   file: webpack and other strict ESM resolvers reject extensionless and directory imports;
 * - dry-runs the JSR publish of `dist/jsr` with type-checking. Run in the package, the jsr CLI
 *   adds `--no-check` (it does for any directory with a package.json), so the dry run runs on
 *   a copy without one.
 *
 * Run after `build`.
 */
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";

import { $ } from "bun";

// Linked from this package's node_modules; their own dependencies resolve through the links.
const PEERS = ["solid-js", "@solidjs/web", "uplot"];

const root = await mkdtemp(join(tmpdir(), "solid-uplot-check-"));
// Not under `root`: the jsr CLI walks up to the nearest package.json, and the consumer's would
// make it skip type-checking.
const jsr = await mkdtemp(join(tmpdir(), "solid-uplot-jsr-"));
const failures: string[] = [];

try {
  const packed = (await $`npm pack --silent --pack-destination ${root}`.text()).trim();
  const installed = join(root, "node_modules/@dschz/solid-uplot");
  await $`mkdir -p ${installed} && tar -xzf ${join(root, packed)} -C ${installed} --strip-components=1`;
  for (const peer of PEERS) {
    await $`mkdir -p ${dirname(join(root, "node_modules", peer))}`;
    await symlink(join(process.cwd(), "node_modules", peer), join(root, "node_modules", peer));
  }

  // Type probes stay inside uncalled functions: they assert types, never run.
  await writeFile(
    join(root, "consumer.ts"),
    `import { createPluginBus, type OnCursorMoveParams, SolidUplot, type SolidUplotProps } from "@dschz/solid-uplot";
import { focusSeries, legend, tooltip, type TooltipProps } from "@dschz/solid-uplot/plugins";
import { getCursorData, getSeriesData, type SeriesDatum } from "@dschz/solid-uplot/utils";

export const used = [createPluginBus, SolidUplot, focusSeries, legend, tooltip, getCursorData, getSeriesData];
export const props = (p: SolidUplotProps): SolidUplotProps => p;
export const probes = {
  // @ts-expect-error a cursor index is a number (fails if the type degraded to any)
  cursorMove: (p: OnCursorMoveParams): string => p.cursor.idx,
  // @ts-expect-error a series label is not a number
  seriesData: (p: OnCursorMoveParams): number => p.seriesData[0]!.label,
  // @ts-expect-error tooltip props carry the cursor data
  tooltip: (p: TooltipProps): string => p.cursor.idx,
  datum: (d: SeriesDatum): string => d.label,
};
`,
  );
  await writeFile(join(root, "package.json"), `{ "type": "module" }\n`);

  const tsc = join(process.cwd(), "node_modules/.bin/tsc");
  for (const resolution of ["bundler", "nodenext"]) {
    const config = {
      compilerOptions: {
        module: resolution === "bundler" ? "esnext" : "nodenext",
        moduleResolution: resolution,
        target: "esnext",
        lib: ["esnext", "dom"],
        strict: true,
        skipLibCheck: false,
        noEmit: true,
        types: [],
      },
      files: ["consumer.ts"],
    };
    await writeFile(join(root, `tsconfig.${resolution}.json`), JSON.stringify(config));
    const result = await $`${tsc} -p ${join(root, `tsconfig.${resolution}.json`)}`
      .cwd(root)
      .nothrow()
      .quiet();
    if (result.exitCode !== 0) failures.push(`types (${resolution}):\n${result.stdout}`);
  }

  const source = join(installed, "dist/source");
  for (const file of await readdir(source, { recursive: true })) {
    if (!/\.jsx?$/.test(file)) continue;
    const code = await readFile(join(source, file), "utf8");
    for (const [, specifier] of code.matchAll(/(?:from|import)\s*\(?\s*["'](\.\.?\/[^"']+)["']/g)) {
      const target = posix.join(posix.dirname(file), specifier!);
      if (!(await Bun.file(join(source, target)).exists())) {
        failures.push(`dist/source/${file}: "${specifier}" is not a file`);
      }
    }
  }

  await mkdir(join(jsr, "dist"), { recursive: true });
  await cp("dist/jsr", join(jsr, "dist/jsr"), { recursive: true });
  for (const file of ["jsr.json", "README.md", "CHANGELOG.md", "LICENSE", "llms.txt"]) {
    await cp(file, join(jsr, file));
  }
  await symlink(join(process.cwd(), "node_modules"), join(jsr, "node_modules"));
  const dryRun = await $`bunx jsr publish --dry-run --allow-dirty`.cwd(jsr).nothrow().quiet();
  // Without ANSI colors (CI runners get colored output, which splits the "Check " marker).
  const dryRunLog = Bun.stripANSI(`${dryRun.stdout}${dryRun.stderr}`);
  if (dryRun.exitCode !== 0 || !dryRunLog.includes("Check ")) {
    failures.push(`jsr publish --dry-run (type-checked), exit ${dryRun.exitCode}:\n${dryRunLog}`);
  }
} finally {
  await rm(root, { recursive: true, force: true });
  await rm(jsr, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`check-package failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("check-package: types (bundler, nodenext), dist/source imports, JSR dry run OK");
