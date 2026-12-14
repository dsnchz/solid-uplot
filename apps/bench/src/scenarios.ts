// Shared by the page (src/main.ts) and the runner (run.ts, executed by Node's type stripping:
// keep this file free of runtime TypeScript-only syntax such as enums).

export type Lib = "uplot" | "solid";
export type Family = "hover" | "mount" | "update" | "zoom";
export type PluginSet = "none" | "focus" | "focus+tooltip" | "legend";

export const hasFocus = (plugins: PluginSet) => plugins.startsWith("focus");

export type Scenario = {
  readonly family: Family;
  readonly series: number;
  readonly charts: number;
  readonly plugins: PluginSet;
  /** Markers pinned to x values (zoom family): hand-written DOM on uPlot, `<Overlay>` on solid. */
  readonly overlays?: number;
};

export type RunResult = {
  /** Milliseconds per measured unit (one mouse move, one mount, one data update). */
  readonly samples: number[];
  /** Canvas paints (uPlot `draw` hook) during the measured units, summed over every chart. */
  readonly paints: number;
  /** Median cost of the harness itself (dispatch + macrotask hop + layout read on an empty node). */
  readonly floor: number;
  readonly crossOriginIsolated: boolean;
};

export const LIBS: readonly Lib[] = ["uplot", "solid"];

export const SCENARIOS: readonly Scenario[] = [
  ...[1, 10, 100].flatMap((series) =>
    [1, 4].flatMap((charts) =>
      (["none", "focus", "focus+tooltip", "legend"] as const).map((plugins): Scenario => ({
        family: "hover",
        series,
        charts,
        plugins,
      })),
    ),
  ),
  ...[10, 100].flatMap((series) =>
    [1, 4].flatMap((charts) =>
      (["none", "legend"] as const).map((plugins): Scenario => ({
        family: "mount",
        series,
        charts,
        plugins,
      })),
    ),
  ),
  ...[10, 100].map((series): Scenario => ({
    family: "update",
    series,
    charts: 1,
    plugins: "none",
  })),
  ...[10, 100].map((overlays): Scenario => ({
    family: "zoom",
    series: 10,
    charts: 1,
    plugins: "none",
    overlays,
  })),
];

export const scenarioId = (s: Scenario) =>
  `${s.family} series=${s.series} charts=${s.charts}${s.plugins === "none" ? "" : ` ${s.plugins}`}` +
  (s.overlays ? ` overlays=${s.overlays}` : "");

export const toQuery = (s: Scenario, lib: Lib) =>
  new URLSearchParams({
    lib,
    family: s.family,
    series: String(s.series),
    charts: String(s.charts),
    plugins: s.plugins,
    overlays: String(s.overlays ?? 0),
  }).toString();

export const fromQuery = (search: string): { scenario: Scenario; lib: Lib } => {
  const q = new URLSearchParams(search);
  return {
    lib: q.get("lib") as Lib,
    scenario: {
      family: q.get("family") as Family,
      series: Number(q.get("series")),
      charts: Number(q.get("charts")),
      plugins: q.get("plugins") as PluginSet,
      overlays: Number(q.get("overlays") ?? 0),
    },
  };
};
