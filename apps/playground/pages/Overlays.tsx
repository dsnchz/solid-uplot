import {
  Band,
  HLine,
  LegendOverlay,
  Marker,
  Overlay,
  SolidUplot,
  TooltipOverlay,
  useUplot,
  VLine,
} from "@dschz/solid-uplot";
import { type Component, createSignal, For, Show } from "solid-js";
import uPlot from "uplot";

// 24 hours of p95 latency at 5-minute steps, deterministic so the page looks the same each load.
const START = Date.UTC(2026, 11, 1) / 1000;

/** The axis shows UTC like the title and tooltip; uPlot draws in the browser's timezone otherwise. */
const utc = (ts: number) => uPlot.tzDate(new Date(ts * 1000), "Etc/UTC");
const STEP = 300;
const xs = Array.from({ length: 288 }, (_, i) => START + i * STEP);
const latency = xs.map((_, i) => {
  const wave = 180 + 60 * Math.sin(i / 20) + 25 * Math.sin(i / 3.7);
  const incident = i >= 150 && i <= 175 ? 220 * Math.sin(((i - 150) / 25) * Math.PI) : 0;
  return Math.round(wave + incident);
});
const data: uPlot.AlignedData = [xs, latency];

type Deploy = {
  readonly id: string;
  readonly time: number;
  readonly title: string;
};

const deploys: Deploy[] = [
  { id: "d1", time: START + 40 * STEP, title: "api v2.31.0" },
  { id: "d2", time: START + 148 * STEP, title: "api v2.32.0 (cache change)" },
  { id: "d3", time: START + 178 * STEP, title: "api v2.32.1 (rollback)" },
  { id: "d4", time: START + 240 * STEP, title: "web v5.4.0" },
];

const incidents = [
  {
    start: START + 150 * STEP,
    end: START + 175 * STEP,
    title: "Cache stampede",
  },
];

const peakIdx = latency.indexOf(Math.max(...latency));
const peak = { time: xs[peakIdx]!, value: latency[peakIdx]! };

const timeLabel = (t: number | null) =>
  t == null ? "" : new Date(t * 1000).toISOString().slice(11, 16) + " UTC";

/**
 * Legend content: a plain component inside <LegendOverlay>, reading the chart (data, the cursor on the
 * bus) through useUplot() instead of receiving props.
 */
const LiveLegend: Component = () => {
  const { cursor, data } = useUplot();
  const value = () => {
    const idx = cursor()?.idx;
    // data(), not u().data: the instance is not reactive, so a data update under a still cursor
    // would be missed
    return idx == null ? "--" : `${data()[1]![idx]} ms`;
  };

  return (
    <div class="rounded border border-gray-200 bg-white/90 px-2 py-1 text-xs shadow-sm">
      <span class="mr-1 inline-block h-2 w-2 rounded-full bg-blue-600" />
      p95 latency: <strong>{value()}</strong>
    </div>
  );
};

/**
 * True while the crosshair is within 6px of x value `x`. Reads the chart's cursor, so any
 * chart child can use it: the deploy markers light up with it, the tooltip lists deploys with it.
 * Pixels rather than values: a deploy between two samples never equals the cursor's x value.
 */
const useNearCursor = () => {
  const { cursor, pos } = useUplot();
  return (x: number) => {
    const current = cursor();
    return current != null && Math.abs(pos.x(x) - current.position.left) <= 6;
  };
};

/** Tooltip content: the value under the crosshair, and the deploys there. */
const CursorTooltip: Component = () => {
  const { cursor, data } = useUplot();
  const near = useNearCursor();
  const idx = () => cursor()?.idx;

  return (
    <div class="rounded border border-gray-200 bg-white px-2 py-1 text-xs shadow">
      <Show when={idx() != null}>
        <div class="text-gray-500">{timeLabel(data()[0][idx()!] ?? null)}</div>
        <div>
          p95 latency: <strong>{data()[1]![idx()!]} ms</strong>
        </div>
      </Show>
      <For each={deploys.filter((d) => near(d.time))}>
        {(deploy) => <div class="mt-1 font-medium text-violet-700">Deploy: {deploy.title}</div>}
      </For>
    </div>
  );
};

/** A deploy marker's button: lights up when the crosshair reaches its deploy. */
const DeployButton: Component<{
  deploy: Deploy;
  selected: boolean;
  onSelect: () => void;
}> = (props) => {
  const near = useNearCursor();
  return (
    <button
      type="button"
      title={props.deploy.title}
      class={[
        "absolute bottom-1 -left-3 h-6 w-6 rounded-full border-2 border-violet-600 text-xs font-bold",
        props.selected ? "bg-violet-600 text-white" : "bg-white text-violet-700",
        near(props.deploy.time) && "ring-4 ring-violet-300",
      ]}
      // Clickable: pointer-events is all it takes (uPlot never drags from content over the plot).
      style={{ "pointer-events": "auto" }}
      onClick={() => props.onSelect()}
    >
      D
    </button>
  );
};

export const OverlaysPage: Component = () => {
  const [threshold, setThreshold] = createSignal(300);
  const [selected, setSelected] = createSignal<Deploy>();
  let chart: uPlot | undefined;

  return (
    <div class="container mx-auto max-w-6xl p-4">
      <h1 class="mb-2 text-3xl font-bold">Overlays (prototype)</h1>
      <p class="mb-6 text-gray-600">
        Plain Solid components placed by data value: <code>&lt;HLine&gt;</code>,{" "}
        <code>&lt;VLine&gt;</code>, <code>&lt;Band&gt;</code>, <code>&lt;Marker&gt;</code>, and{" "}
        <code>&lt;Overlay&gt;</code> for anything else, either as a function of positions or with
        plain components inside; <code>&lt;LegendOverlay&gt;</code> for the live legend (top left);{" "}
        <code>&lt;TooltipOverlay&gt;</code> for the value and deploys under the crosshair, which
        also lights up the deploy markers it passes. Drag across the chart to zoom, move the
        threshold slider, click a deploy: everything stays on its data point with no uPlot hook
        code.
      </p>

      <div class="mb-4 flex flex-wrap items-center gap-6">
        <label class="flex items-center gap-2 text-sm">
          SLO threshold: <strong class="w-16">{threshold()} ms</strong>
          <input
            type="range"
            min="100"
            max="450"
            step="10"
            value={threshold()}
            onInput={(e) => setThreshold(Number(e.currentTarget.value))}
          />
        </label>
        <button
          type="button"
          class="rounded border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-50"
          onClick={() => chart?.setScale("x", { min: xs[0]!, max: xs[xs.length - 1]! })}
        >
          Reset zoom
        </button>
      </div>

      <div class="rounded-lg border border-gray-200 bg-white p-4">
        <SolidUplot
          data={data}
          width={940}
          height={380}
          scales={{ y: { range: [0, 500] } }}
          tzDate={utc}
          series={[{}, { label: "p95 latency (ms)", stroke: "#2563eb", width: 2 }]}
          onCreate={(u) => (chart = u)}
        >
          {/* Behind the series: the breach zone above the SLO, and incident windows */}
          <Band y1={threshold()} y2={500} fill="rgba(245, 158, 11, 0.08)" />
          <For each={incidents}>
            {(incident) => (
              <Band x1={incident.start} x2={incident.end} fill="rgba(239, 68, 68, 0.15)">
                <span class="absolute bottom-9 left-1 whitespace-nowrap text-xs font-medium text-red-700">
                  {incident.title}
                </span>
              </Band>
            )}
          </For>

          {/* A badge pinned to the worst point: the dot is centred on it, the label to its right */}
          <Marker x={peak.time} y={peak.value} style={{ transform: "translate(-6px, -50%)" }}>
            <span class="flex items-center gap-1 whitespace-nowrap">
              <span class="h-3 w-3 rounded-full border-2 border-white bg-red-600 shadow" />
              <span class="rounded bg-red-600 px-1 text-xs text-white">peak {peak.value} ms</span>
            </span>
          </Marker>

          {/* A legend child: placed in a corner of the plotting area, content is yours */}
          <LegendOverlay>
            <LiveLegend />
          </LegendOverlay>

          {/* Anything else: a readout of the visible time range, from pos.scale() */}
          <Overlay>
            {(pos) => (
              <span class="absolute top-1 right-2 rounded bg-white/80 px-1 text-xs text-gray-600">
                {timeLabel(pos.scale("x").min)} – {timeLabel(pos.scale("x").max)}
              </span>
            )}
          </Overlay>

          {/* Above the series: the SLO threshold and clickable deploy markers */}
          <HLine y={threshold()} stroke="#f59e0b" width={2} dashed>
            <span class="absolute right-1 -top-5 rounded bg-amber-500 px-1 text-xs text-white">
              SLO {threshold()} ms
            </span>
          </HLine>

          <For each={deploys}>
            {(deploy) => (
              <VLine x={deploy.time} stroke="#9ca3af">
                <DeployButton
                  deploy={deploy}
                  selected={selected() === deploy}
                  onSelect={() => setSelected(deploy)}
                />
              </VLine>
            )}
          </For>

          {/* The tooltip and the deploy buttons read the same cursor from the bus */}
          <TooltipOverlay placement="top-right">
            <CursorTooltip />
          </TooltipOverlay>
        </SolidUplot>
      </div>

      <div class="mt-4 min-h-12 rounded-lg border border-gray-200 bg-white p-3 text-sm">
        <Show
          when={selected()}
          fallback={<span class="text-gray-500">Click a deploy marker.</span>}
        >
          {(deploy) => (
            <span>
              <strong>{deploy().title}</strong> deployed at{" "}
              {new Date(deploy().time * 1000).toUTCString()}
            </span>
          )}
        </Show>
      </div>
    </div>
  );
};
