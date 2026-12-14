// Perf harness: SolidUplot vs raw uPlot, same data and options, in a real Chromium.
//
//   bun run bench                         all scenarios, writes results/latest.json
//   bun run bench -- --filter hover       only scenarios whose id contains "hover"
//   bun run bench -- --save before        also writes results/before.json
//   bun run bench -- --compare before     adds a before → now table
//   bun run bench -- --rounds 5           more alternating rounds (default 3)
//
// To look at one scenario: `bun run dev` in apps/bench, then open
//   /?inspect&lib=solid&family=hover&series=10&charts=4&plugins=legend
//
// Timings are machine-specific: compare runs from the same machine, and read the
// solid/uPlot ratio (measured side by side in one run) as the portable number.

import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { chromium } from "@playwright/test";
import { build, preview } from "vite";

import { type Lib, LIBS, type RunResult, scenarioId, SCENARIOS, toQuery } from "./src/scenarios.ts";

type Stats = {
  readonly median: number;
  readonly p95: number;
  readonly n: number;
  /** Canvas paints per 100 measured units (mouse moves, mounts, updates). */
  readonly paintsPer100: number;
  readonly floor: number;
};

type Results = {
  readonly meta: {
    readonly date: string;
    readonly commit: string;
    readonly browser: string;
    readonly rounds: number;
  };
  readonly scenarios: Record<string, Partial<Record<Lib, Stats>>>;
};

const benchDir = fileURLToPath(new URL(".", import.meta.url));
const resultsDir = `${benchDir}results`;

const { values: args } = parseArgs({
  options: {
    filter: { type: "string" },
    save: { type: "string" },
    compare: { type: "string" },
    rounds: { type: "string", default: "3" },
  },
});
const rounds = Number(args.rounds);

const quantile = (xs: number[], q: number) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!;
};

const fmt = (ms: number) => (ms < 1 ? ms.toFixed(3) : ms.toFixed(2));

const git = (cmd: string) => execSync(`git ${cmd}`, { cwd: benchDir, encoding: "utf8" }).trim();
const commit = `${git("rev-parse --short HEAD")}${git("status --porcelain -- ../../packages") ? "+dirty" : ""}`;

const scenarios = SCENARIOS.filter((s) => !args.filter || scenarioId(s).includes(args.filter));
if (scenarios.length === 0) throw new Error(`No scenario matches --filter ${args.filter}`);

await build({ root: benchDir, logLevel: "warn" });
const server = await preview({ root: benchDir, logLevel: "warn" });
const baseUrl = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 1400 } });

const results: Results = {
  meta: {
    date: new Date().toISOString(),
    commit,
    browser: `chromium ${browser.version()}`,
    rounds,
  },
  scenarios: {},
};

try {
  for (const [i, scenario] of scenarios.entries()) {
    const id = scenarioId(scenario);
    process.stderr.write(`[${i + 1}/${scenarios.length}] ${id}\n`);
    const runs: Record<Lib, RunResult[]> = { uplot: [], solid: [] };

    for (let round = 0; round < rounds; round++) {
      // Alternate which library goes first, so drift (thermal, GC, caches) hits both.
      const order = round % 2 === 0 ? LIBS : [...LIBS].reverse();
      for (const lib of order) {
        const page = await context.newPage();
        const errors: Error[] = [];
        page.on("pageerror", (err) => errors.push(err));
        await page.goto(`${baseUrl}?${toQuery(scenario, lib)}`);
        const result = await page.evaluate(() => window.__bench.run());
        if (errors.length > 0) throw errors[0];
        if (!result.crossOriginIsolated) {
          throw new Error("Page is not cross-origin isolated: timer resolution would be 100µs");
        }
        runs[lib].push(result);
        await page.close();
      }
    }

    results.scenarios[id] = Object.fromEntries(
      LIBS.map((lib) => {
        const samples = runs[lib].flatMap((r) => r.samples);
        const paints = runs[lib].reduce((sum, r) => sum + r.paints, 0);
        const stats: Stats = {
          median: quantile(samples, 0.5),
          p95: quantile(samples, 0.95),
          n: samples.length,
          paintsPer100: (paints / samples.length) * 100,
          floor: quantile(
            runs[lib].map((r) => r.floor),
            0.5,
          ),
        };
        return [lib, stats];
      }),
    );
  }
} finally {
  await browser.close();
  await server.close();
}

const rows = Object.entries(results.scenarios).map(([id, { uplot, solid }]) => {
  const ratio = uplot && solid ? `${(solid.median / uplot.median).toFixed(2)}×` : "–";
  return `| ${id} | ${fmt(uplot!.median)} / ${fmt(uplot!.p95)} | ${fmt(solid!.median)} / ${fmt(solid!.p95)} | ${ratio} | ${Math.round(uplot!.paintsPer100)} / ${Math.round(solid!.paintsPer100)} |`;
});

const floor = quantile(
  Object.values(results.scenarios).flatMap((s) => LIBS.map((lib) => s[lib]!.floor)),
  0.5,
);

const out = [
  `## solid-uplot vs uPlot (${results.meta.commit}, ${results.meta.browser}, ${rounds} rounds)`,
  "",
  "ms per unit (one mouse move / mount / data update), median / p95; harness floor " +
    `${fmt(floor)} ms is included in every number. Paints per 100 units: uPlot / solid.`,
  "",
  "| scenario | uPlot | solid | solid ÷ uPlot | paints/100 |",
  "|---|---:|---:|---:|---:|",
  ...rows,
];

if (args.compare) {
  const before: Results = JSON.parse(readFileSync(`${resultsDir}/${args.compare}.json`, "utf8"));
  out.push(
    "",
    `## ${args.compare} (${before.meta.commit}) → now (${results.meta.commit})`,
    "",
    "| scenario | lib | median before → now | Δ | paints/100 before → now |",
    "|---|---|---:|---:|---:|",
  );
  for (const [id, now] of Object.entries(results.scenarios)) {
    for (const lib of LIBS) {
      const a = before.scenarios[id]?.[lib];
      const b = now[lib];
      if (!a || !b) continue;
      const delta = ((b.median - a.median) / a.median) * 100;
      out.push(
        `| ${id} | ${lib} | ${fmt(a.median)} → ${fmt(b.median)} | ${delta > 0 ? "+" : ""}${delta.toFixed(0)}% | ${Math.round(a.paintsPer100)} → ${Math.round(b.paintsPer100)} |`,
      );
    }
  }
}

console.log(out.join("\n"));

mkdirSync(resultsDir, { recursive: true });
writeFileSync(`${resultsDir}/latest.json`, JSON.stringify(results, null, 2));
if (args.save) writeFileSync(`${resultsDir}/${args.save}.json`, JSON.stringify(results, null, 2));
