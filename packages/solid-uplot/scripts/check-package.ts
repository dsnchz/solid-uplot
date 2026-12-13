/**
 * Checks the package as consumers receive it: packs it, installs the tarball into a temporary
 * consumer project, and
 *
 * - type-checks imports of every entry with `skipLibCheck: false`, under `bundler` and
 *   `nodenext` resolution. The repo's own tsconfig skips lib checks, which once hid a
 *   declaration import that resolved to a JS file and typed `OnCursorMoveParams` as `any`;
 * - checks every relative import in `dist/source` (the `solid` condition) names an existing
 *   file: webpack and other strict ESM resolvers reject extensionless and directory imports;
 * - type-checks `dist/jsr` as JSR consumers do, with `deno check` and `jsr.json`'s import map,
 *   and the same type probes. The jsr CLI does not type-check (0.15+ dropped it);
 * - dry-runs the JSR publish of `dist/jsr` (module graph, slow types, published files).
 *
 * The JSR checks run on a copy without a package.json, which Deno would resolve through
 * instead of `jsr.json`. Run after `build`.
 */
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";

import { $ } from "bun";

// Linked from this package's node_modules; their own dependencies resolve through the links.
const PEERS = ["solid-js", "@solidjs/web", "uplot"];

const root = await mkdtemp(join(tmpdir(), "solid-uplot-check-"));
// Not under `root`: Deno and the jsr CLI walk up to the nearest package.json.
const jsr = await mkdtemp(join(tmpdir(), "solid-uplot-jsr-"));
const failures: string[] = [];
const bin = (name: string) => join(process.cwd(), "node_modules/.bin", name);

type Entries = Readonly<Record<"index" | "plugins" | "utils", string>>;

// Type probes stay inside uncalled functions: they assert types, never run.
const consumer = (from: Entries) =>
  `import { createPluginBus, type OnCursorMoveParams, SolidUplot, type SolidUplotProps } from "${from.index}";
import { focusSeries, legend, tooltip, type TooltipProps } from "${from.plugins}";
import { getCursorData, getSeriesData, type SeriesDatum } from "${from.utils}";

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
`;

try {
  const packed = (await $`npm pack --silent --pack-destination ${root}`.text()).trim();
  const installed = join(root, "node_modules/@dschz/solid-uplot");
  await $`mkdir -p ${installed} && tar -xzf ${join(root, packed)} -C ${installed} --strip-components=1`;
  for (const peer of PEERS) {
    await $`mkdir -p ${dirname(join(root, "node_modules", peer))}`;
    await symlink(join(process.cwd(), "node_modules", peer), join(root, "node_modules", peer));
  }

  await writeFile(
    join(root, "consumer.ts"),
    consumer({
      index: "@dschz/solid-uplot",
      plugins: "@dschz/solid-uplot/plugins",
      utils: "@dschz/solid-uplot/utils",
    }),
  );
  await writeFile(join(root, "package.json"), `{ "type": "module" }\n`);

  const tsc = bin("tsc");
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
  await writeFile(
    join(jsr, "consumer.ts"),
    consumer({
      index: "./dist/jsr/index.js",
      plugins: "./dist/jsr/plugins.js",
      utils: "./dist/jsr/utils.js",
    }),
  );
  // Each step must print its marker, so a tool that silently skips the work fails the check.
  // Without ANSI colors: CI runners get colored output, which splits the markers.
  const steps = [
    {
      name: "deno check (dist/jsr)",
      marker: "Check ",
      command: [
        bin("deno"),
        "check",
        "--config",
        "jsr.json",
        "consumer.ts",
        "dist/jsr/index.js",
        "dist/jsr/plugins.js",
        "dist/jsr/utils.js",
      ],
    },
    {
      name: "jsr publish --dry-run",
      marker: "Checking for slow types",
      command: [bin("jsr"), "publish", "--dry-run", "--allow-dirty"],
    },
  ];
  for (const { name, marker, command } of steps) {
    const result = await $`${command}`.cwd(jsr).nothrow().quiet();
    const log = Bun.stripANSI(`${result.stdout}${result.stderr}`);
    if (result.exitCode !== 0 || !log.includes(marker)) {
      failures.push(`${name}, exit ${result.exitCode}:\n${log}`);
    }
  }
} finally {
  await rm(root, { recursive: true, force: true });
  await rm(jsr, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`check-package failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(
  "check-package: types (bundler, nodenext), dist/source imports, JSR types (deno), JSR dry run OK",
);
