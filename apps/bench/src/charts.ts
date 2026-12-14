import "uplot/dist/uPlot.min.css";

import uPlot from "uplot";

import { hasFocus, type Scenario } from "./scenarios.ts";

export const POINTS = 500;
export const WIDTH = 800;
export const HEIGHT = 300;
/** Focus distance, the same for uPlot's `cursor.focus.prox` and `focusSeries({ pxThreshold })`. */
export const FOCUS_PX = 5;
export const UNFOCUSED_ALPHA = 0.1;
const SYNC_KEY = "bench";

/** What a scenario needs from a mounted set of charts, whichever library drew them. */
export type Mounted = {
  /** Every chart's `.u-over`, in mount order (filled once the charts exist). */
  readonly overs: () => HTMLElement[];
  /** Every chart's uPlot instance, in mount order. */
  readonly uplots: () => uPlot[];
  readonly setData: (data: uPlot.AlignedData) => void;
  readonly destroy: () => void;
};

export type MountFn = (
  container: HTMLElement,
  scenario: Scenario,
  data: uPlot.AlignedData,
  onPaint: () => void,
) => Mounted;

/** Deterministic PRNG (mulberry32), so both libraries and every run see the same data. */
const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Random walks, one per series, that overlap enough for focus to change along a sweep. */
export const createStream = (series: number) => {
  const next = rng(42);
  const last = Array.from({ length: series }, (_, i) => (i * 100) / series);
  let x = 0;

  const step = () => {
    const ys = last.map((y, i) => {
      last[i] = y + (next() - 0.5) * 4;
      return last[i]!;
    });
    return { x: x++, ys };
  };

  const initial = (): uPlot.AlignedData => {
    const xs: number[] = [];
    const cols: number[][] = Array.from({ length: series }, () => []);
    for (let p = 0; p < POINTS; p++) {
      const { x, ys } = step();
      xs.push(x);
      ys.forEach((y, i) => cols[i]!.push(y));
    }
    return [xs, ...cols];
  };

  /** The next sliding window: drop the oldest point, append one (new arrays, as an app would). */
  const advance = (data: uPlot.AlignedData): uPlot.AlignedData => {
    const { x, ys } = step();
    return [
      [...(data[0] as number[]).slice(1), x],
      ...ys.map((y, i) => [...(data[i + 1] as number[]).slice(1), y]),
    ];
  };

  return { initial, advance };
};

/** x values for `n` markers, spread evenly over the data. */
export const markerXs = (n: number) =>
  Array.from({ length: n }, (_, i) => (i + 0.5) * (POINTS / n));

const MARKER_STYLE = "position:absolute;top:0;width:1px;height:100%;background:#888";

/**
 * Markers the way a raw uPlot app writes them (the snippet in issue #5): DOM nodes in `u.over`,
 * re-positioned in the setScale and setSize hooks.
 */
const handWrittenMarkers = (xs: number[]): uPlot.Hooks.Arrays => {
  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  const markers = xs.map(() => {
    const el = layer.appendChild(document.createElement("div"));
    el.style.cssText = MARKER_STYLE;
    return el;
  });
  const place = (u: uPlot) =>
    markers.forEach((el, i) => {
      el.style.left = `${u.valToPos(xs[i]!, "x")}px`;
    });

  return {
    ready: [
      (u) => {
        u.over.appendChild(layer);
        place(u);
      },
    ],
    setScale: [
      (u, key) => {
        if (key === "x") place(u);
      },
    ],
    setSize: [place],
  };
};

const color = (i: number) => `hsl(${(i * 137.5) % 360} 70% 45%)`;

/** Options both libraries receive, so the comparison is like for like. */
export const sharedOptions = (s: Scenario): Omit<uPlot.Options, "width" | "height"> => ({
  legend: { show: false },
  scales: { x: { time: false } },
  series: [
    {},
    ...Array.from({ length: s.series }, (_, i) => ({ label: `S${i + 1}`, stroke: color(i) })),
  ],
  // Multi-chart pages sync crosshairs the uPlot way in both libraries.
  cursor: s.charts > 1 ? { sync: { key: SYNC_KEY } } : {},
});

/** Raw uPlot, configured the way a user would get the same behavior without the wrapper. */
export const mountUplot: MountFn = (container, s, data, onPaint) => {
  const focus = hasFocus(s.plugins);
  const base = sharedOptions(s);
  const charts = Array.from({ length: s.charts }, () => {
    const el = container.appendChild(document.createElement("div"));
    return new uPlot(
      {
        ...base,
        width: WIDTH,
        height: HEIGHT,
        cursor: {
          ...base.cursor,
          ...(focus && { focus: { prox: FOCUS_PX } }),
          // uPlot mirrors focus across synced charts through setSeries sync.
          ...(s.charts > 1 && { sync: { key: SYNC_KEY, setSeries: focus } }),
        },
        ...(focus && { focus: { alpha: UNFOCUSED_ALPHA } }),
        // uPlot's built-in legend: a row per series with its value at the cursor, updated on
        // every move. The solid side renders the same rows through the legend plugin.
        ...(s.plugins === "legend" && { legend: { show: true } }),
        hooks: {
          draw: [onPaint],
          ...(s.overlays ? handWrittenMarkers(markerXs(s.overlays)) : {}),
        },
      },
      data,
      el,
    );
  });

  return {
    overs: () => charts.map((u) => u.over),
    uplots: () => charts,
    setData: (next) => charts.forEach((u) => u.setData(next)),
    destroy: () => {
      charts.forEach((u) => u.destroy());
      container.replaceChildren();
    },
  };
};
