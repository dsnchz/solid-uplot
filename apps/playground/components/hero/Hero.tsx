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
import { createElementSize } from "@solid-primitives/resize-observer";
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import type uPlot from "uplot";

import { createDrag } from "./createDrag";
import { ResizableFrame } from "./ResizableFrame";
import { type Deploy, FIRST_HEAD, STEP, windowAt } from "./stream";

const P50 = "#10b981";
const P95 = "#2563eb";
const TICK_MS = 1000;

type Range = { readonly min: number; readonly max: number };
type Shown = { readonly p50: boolean; readonly p95: boolean };

// Options live at module scope: the chart compares them by content, and functions by reference.
const yRange: uPlot.Range.Function = (_u, _min, max) => [
  0,
  Math.max(400, Math.ceil((max * 1.15) / 100) * 100),
];
const AXIS: uPlot.Axis = {
  stroke: "#64748b",
  grid: { stroke: "#f1f5f9", width: 1 },
  ticks: { stroke: "#e2e8f0", width: 1, size: 4 },
};
const MAIN_AXES: uPlot.Axis[] = [
  AXIS,
  { ...AXIS, size: 64, values: (_u, values) => values.map((v) => `${v} ms`) },
];
const MAIN_SCALES: uPlot.Scales = { y: { range: yRange } };
const MAIN_CURSOR: uPlot.Cursor = {
  drag: { x: true, y: false, setScale: false },
  points: { size: 9, width: 2 },
};
// The minimap keeps a hidden y axis as wide as the main chart's, so the two x ranges line up.
const MINIMAP_AXES: uPlot.Axis[] = [
  { show: false },
  {
    size: 64,
    stroke: "transparent",
    grid: { show: false },
    ticks: { show: false },
    values: (_u, v) => v.map(() => ""),
  },
];
// The minimap fills its height: its line is a shape to brush over, not values to read.
const MINIMAP_SCALES: uPlot.Scales = { y: { range: (_u, _min, max) => [0, max] } };
const MINIMAP_CURSOR: uPlot.Cursor = {
  drag: { x: true, y: false, setScale: false },
  y: false,
  points: { show: false },
};
const MINIMAP_SERIES: uPlot.Series[] = [
  {},
  { stroke: P95, width: 1, fill: "rgba(37, 99, 235, 0.12)" },
];

const clock = (t: number | null | undefined) =>
  t == null
    ? ""
    : new Date(t * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** True while the crosshair is within 6px of x value `x`. */
const useNearCursor = () => {
  const { cursor, pos } = useUplot();
  return (x: number) => {
    const current = cursor();
    return current != null && Math.abs(pos.x(x) - current.position.left) <= 6;
  };
};

/** The legend: values under the crosshair (the latest ones otherwise). A click shows or hides a series. */
const Legend: Component<{ shown: Shown; onToggle: (key: keyof Shown) => void }> = (props) => {
  const { cursor, data } = useUplot();
  const valueOf = (series: 1 | 2) => {
    const ys = data()[series]!;
    const idx = cursor()?.idx ?? ys.length - 1;
    return ys[idx];
  };
  const rows = [
    { key: "p95" as const, label: "p95", color: P95, series: 2 as const },
    { key: "p50" as const, label: "p50", color: P50, series: 1 as const },
  ];
  return (
    <div class="flex flex-col gap-0.5 rounded-lg border border-gray-200 bg-white/90 p-1 text-xs shadow-sm backdrop-blur">
      <For each={rows}>
        {(row) => (
          <button
            type="button"
            class={[
              "flex items-center gap-2 rounded px-1.5 py-0.5 text-left hover:bg-gray-100",
              !props.shown[row.key] && "opacity-40",
            ]}
            style={{ "pointer-events": "auto" }}
            title={props.shown[row.key] ? `Hide ${row.label}` : `Show ${row.label}`}
            onClick={() => props.onToggle(row.key)}
          >
            <span class="h-2 w-2 rounded-full" style={{ background: row.color }} />
            <span class="w-7 text-gray-600">{row.label}</span>
            <strong class="w-14 text-right tabular-nums text-gray-900">
              {props.shown[row.key] ? `${valueOf(row.series) ?? "--"} ms` : "hidden"}
            </strong>
          </button>
        )}
      </For>
    </div>
  );
};

const Tooltip: Component<{ deploys: readonly Deploy[]; slo: number }> = (props) => {
  const { cursor, data } = useUplot();
  const near = useNearCursor();
  const idx = () => cursor()?.idx;
  const p95 = () => data()[2]![idx()!];
  return (
    <div class="min-w-36 rounded-lg border border-gray-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur">
      <Show when={idx() != null}>
        <div class="mb-1 font-medium text-gray-500">{clock(data()[0][idx()!])}</div>
        <div class="flex justify-between gap-3">
          <span class="text-gray-600">p95</span>
          <strong class={(p95() ?? 0) > props.slo ? "text-red-600" : "text-gray-900"}>
            {p95()} ms
          </strong>
        </div>
        <div class="flex justify-between gap-3">
          <span class="text-gray-600">p50</span>
          <strong class="text-gray-900">{data()[1]![idx()!]} ms</strong>
        </div>
      </Show>
      <For each={props.deploys.filter((d) => near(d.time))}>
        {(deploy) => <div class="mt-1 font-medium text-violet-700">Deploy: {deploy.title}</div>}
      </For>
    </div>
  );
};

/** The area above the SLO, up to the top of the y scale (read from pos.scale). */
const BreachZone: Component<{ slo: number }> = (props) => {
  const { pos } = useUplot();
  return (
    <Band y1={props.slo} y2={pos.scale("y").max ?? props.slo} fill="rgba(245, 158, 11, 0.07)" />
  );
};

/** The SLO line, with a badge that drags it: positions back to values through uPlot's posToVal. */
const SloLine: Component<{ value: number; onChange: (value: number) => void }> = (props) => {
  const { u } = useUplot();
  const drag = createDrag((event) => {
    const chart = u();
    const top = chart.over.getBoundingClientRect().top;
    const value = chart.posToVal(event.clientY - top, "y");
    const max = chart.scales["y"]?.max ?? 1000;
    props.onChange(Math.min(Math.max(Math.round(value / 5) * 5, 50), max));
  });
  return (
    <HLine y={props.value} stroke="#f59e0b" width={2} dashed>
      <button
        type="button"
        title="Drag to move the SLO"
        class={[
          "absolute right-2 -top-3 flex cursor-ns-resize items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-white shadow",
          drag.active() && "ring-4 ring-amber-200",
        ]}
        style={{ "pointer-events": "auto", "touch-action": "none" }}
        onPointerDown={drag.start}
      >
        <svg viewBox="0 0 8 12" class="h-3 w-2" fill="currentColor">
          <path d="M4 0 8 4H0zM4 12 0 8h8z" />
        </svg>
        SLO {props.value} ms
      </button>
    </HLine>
  );
};

const DeployMarker: Component<{ deploy: Deploy; selected: boolean; onSelect: () => void }> = (
  props,
) => {
  const near = useNearCursor();
  return (
    <VLine
      x={props.deploy.time}
      stroke={props.deploy.kind === "rollback" ? "#a78bfa" : "#c4b5fd"}
      dashed
    >
      <button
        type="button"
        title={props.deploy.title}
        class={[
          "absolute bottom-1 -left-3 h-6 w-6 rounded-full border-2 border-violet-600 text-[10px] font-bold transition-shadow",
          props.selected ? "bg-violet-600 text-white" : "bg-white text-violet-700",
          near(props.deploy.time) && "ring-4 ring-violet-300",
        ]}
        style={{ "pointer-events": "auto" }}
        onClick={() => props.onSelect()}
      >
        {props.deploy.kind === "rollback" ? "R" : "D"}
      </button>
    </VLine>
  );
};

/** A summary pinned beside the drag-selected range, from useUplot().selection(). */
const SelectionCard: Component<{ slo: number; onZoom: (range: Range) => void }> = (props) => {
  const { data, selection, clearSelection, pos } = useUplot();
  const stats = createMemo(() => {
    const current = selection();
    if (!current) return undefined;
    const [xs, , p95] = data();
    const values: number[] = [];
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i]!;
      const y = p95![i];
      if (x >= current.x.min && x <= current.x.max && y != null) values.push(y);
    }
    if (values.length === 0) return undefined;
    return {
      minutes: values.length,
      avg: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
      max: Math.max(...values),
      over: values.filter((v) => v > props.slo).length,
    };
  });
  // Beside the selection's right edge, or its left edge when there's no room on the right.
  const leftOf = (current: { left: number; width: number }) => {
    const right = current.left + current.width + 8;
    return right + 170 <= pos.width ? right : Math.max(current.left - 178, 4);
  };

  return (
    // Gated on selection() itself, read through the Show accessor: children never read a cleared
    // selection, even when a zoom and a clear land in the same update.
    <Show when={selection()}>
      {(current) => (
        <div
          class="absolute top-12 w-[170px] rounded-lg border border-gray-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur"
          style={{ left: `${leftOf(current())}px`, "pointer-events": "auto" }}
        >
          <div class="font-semibold text-gray-900">
            {stats()?.minutes ?? 0} min selected{current().dragging ? "…" : ""}
          </div>
          <div class="mt-1 text-gray-600">
            avg p95 <strong class="text-gray-900">{stats()?.avg ?? "--"} ms</strong>
          </div>
          <div class="text-gray-600">
            max p95 <strong class="text-gray-900">{stats()?.max ?? "--"} ms</strong>
          </div>
          <div class="text-gray-600">
            over SLO{" "}
            <strong class={(stats()?.over ?? 0) > 0 ? "text-red-600" : "text-gray-900"}>
              {stats()?.over ?? 0} min
            </strong>
          </div>
          <Show when={!current().dragging}>
            <div class="mt-2 flex gap-1.5">
              <button
                type="button"
                class="rounded-md bg-blue-600 px-2 py-1 font-medium text-white hover:bg-blue-700"
                onClick={() => {
                  props.onZoom(current().x);
                  clearSelection();
                }}
              >
                Zoom in
              </button>
              <button
                type="button"
                class="rounded-md border border-gray-300 px-2 py-1 hover:bg-gray-50"
                onClick={clearSelection}
              >
                Clear
              </button>
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
};

/** The minimap's brush: a drag-selection there zooms the main chart, then clears itself. */
const Brush: Component<{ onBrush: (range: Range) => void }> = (props) => {
  const { selection, clearSelection } = useUplot();
  createEffect(
    // The released range. Read the fields: the selection is one store object whose leaves change
    // in place, so returning it alone would not re-run when `dragging` turns false.
    () => {
      const current = selection();
      return current && !current.dragging ? { min: current.x.min, max: current.x.max } : undefined;
    },
    (range) => {
      if (!range) return;
      props.onBrush(range);
      clearSelection();
    },
  );
  return null;
};

export const Hero: Component = () => {
  // Sample 0's time, so that the newest sample reads as "now".
  const anchor = Math.floor(Date.now() / 1000 / STEP) * STEP - (FIRST_HEAD - 1) * STEP;
  const [head, setHead] = createSignal(FIRST_HEAD);
  const [live, setLive] = createSignal(true);
  const [zoom, setZoom] = createSignal<Range>();
  const [slo, setSlo] = createSignal(300);
  const [shown, setShown] = createSignal<Shown>({ p50: true, p95: true });
  const [selected, setSelected] = createSignal<Deploy>();
  const [created, setCreated] = createSignal(0);
  let main: uPlot | undefined;

  const view = createMemo(() => windowAt(head(), anchor));
  // windowAt builds plain arrays
  const xs = () => view().data[0] as number[];
  const p95 = () => view().data[2] as number[];
  const minimapData = createMemo((): uPlot.AlignedData => [view().data[0], view().data[2]!]);

  const timer = setInterval(() => {
    if (live()) setHead((h) => h + 1);
  }, TICK_MS);
  onCleanup(() => clearInterval(timer));

  const zoomTo = (range: Range) => {
    setLive(false); // a zoom freezes the stream, like any monitoring dashboard
    setZoom({ min: range.min, max: range.max });
    main?.setScale("x", { min: range.min, max: range.max });
  };
  const backToLive = () => {
    setZoom(undefined);
    setLive(true);
    main?.setScale("x", { min: xs()[0]!, max: xs()[xs().length - 1]! });
  };

  const series = (): uPlot.Series[] => [
    {},
    { label: "p50", stroke: P50, width: 1.5, show: shown().p50 },
    { label: "p95", stroke: P95, width: 2, fill: "rgba(37, 99, 235, 0.07)", show: shown().p95 },
  ];

  const peak = createMemo(() => {
    const values = p95();
    let best = 0;
    for (let i = 1; i < values.length; i++) if (values[i]! > values[best]!) best = i;
    return { time: xs()[best]!, value: values[best]! };
  });
  const minutesOver = () => p95().filter((v) => v > slo()).length;

  // Signal refs: the boxes render inside <ResizableFrame>'s children, after this body runs, so
  // createElementSize must see them arrive.
  const [mainBox, setMainBox] = createSignal<HTMLDivElement>();
  const [minimapBox, setMinimapBox] = createSignal<HTMLDivElement>();
  const mainSize = createElementSize(mainBox);
  const minimapSize = createElementSize(minimapBox);

  return (
    <section>
      {/* What the visitor can do, and proof of what it costs */}
      <div class="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <Show
          when={!zoom()}
          fallback={
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 font-medium text-white hover:bg-blue-700"
              onClick={backToLive}
            >
              ← Back to live
            </button>
          }
        >
          <button
            type="button"
            class={[
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium",
              live()
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-gray-300 bg-white text-gray-600",
            ]}
            title={live() ? "Pause the stream" : "Resume the stream"}
            onClick={() => setLive((v) => !v)}
          >
            <span class="relative flex h-2 w-2">
              <Show when={live()}>
                <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              </Show>
              <span
                class={[
                  "relative inline-flex h-2 w-2 rounded-full",
                  live() ? "bg-emerald-500" : "bg-gray-400",
                ]}
              />
            </span>
            {live() ? "Live · 1 sample/s" : "Paused"}
          </button>
        </Show>
        <Stat label="p95 now" value={`${p95()[p95().length - 1]} ms`} />
        <Stat
          label="over SLO (6h)"
          value={`${minutesOver()} min`}
          tone={minutesOver() > 0 ? "bad" : undefined}
        />
        <Stat
          label="chart size"
          value={`${Math.round(mainSize.width ?? 0)} × ${Math.round(mainSize.height ?? 0)}`}
        />
        <Stat
          label="chart rebuilds"
          value={String(Math.max(created() - 2, 0))}
          tone="good"
          title="onCreate calls beyond the first of each chart. Streaming, resizing, zooming, toggling a series and moving the SLO all update the existing charts."
        />
      </div>

      <ResizableFrame>
        <div class="flex h-full flex-col gap-1 p-3">
          <div ref={setMainBox} class="min-h-0 flex-1" onDblClick={backToLive}>
            <Show when={mainSize.width && mainSize.height}>
              <SolidUplot
                data={view().data}
                series={series()}
                axes={MAIN_AXES}
                scales={MAIN_SCALES}
                cursor={MAIN_CURSOR}
                width={mainSize.width!}
                height={mainSize.height!}
                onCreate={(u) => {
                  main = u;
                  setCreated((n) => n + 1);
                }}
              >
                <BreachZone slo={slo()} />
                <For each={view().incidents}>
                  {(incident) => (
                    <Band x1={incident.start} x2={incident.end} fill="rgba(239, 68, 68, 0.12)">
                      <span class="absolute bottom-9 left-1 text-xs font-medium whitespace-nowrap text-red-700">
                        {incident.title}
                      </span>
                    </Band>
                  )}
                </For>

                <Show when={shown().p95}>
                  <Marker
                    x={peak().time}
                    y={peak().value}
                    style={{ transform: "translate(-6px, -50%)" }}
                  >
                    <span class="flex items-center gap-1 whitespace-nowrap">
                      <span class="h-3 w-3 rounded-full border-2 border-white bg-red-600 shadow" />
                      <span class="rounded bg-red-600 px-1 text-xs text-white">
                        peak {peak().value} ms
                      </span>
                    </span>
                  </Marker>
                </Show>

                <SloLine value={slo()} onChange={setSlo} />

                <For each={view().deploys}>
                  {(deploy) => (
                    <DeployMarker
                      deploy={deploy}
                      selected={selected()?.id === deploy.id}
                      onSelect={() => setSelected(deploy)}
                    />
                  )}
                </For>

                <LegendOverlay>
                  <Legend
                    shown={shown()}
                    onToggle={(key) => setShown((s) => ({ ...s, [key]: !s[key] }))}
                  />
                </LegendOverlay>

                <Overlay>
                  <SelectionCard slo={slo()} onZoom={zoomTo} />
                </Overlay>

                <TooltipOverlay>
                  <Tooltip deploys={view().deploys} slo={slo()} />
                </TooltipOverlay>
              </SolidUplot>
            </Show>
          </div>

          <div ref={setMinimapBox} class="h-16 shrink-0" title="Drag here to zoom the chart above">
            <Show when={minimapSize.width}>
              <SolidUplot
                data={minimapData()}
                series={MINIMAP_SERIES}
                axes={MINIMAP_AXES}
                scales={MINIMAP_SCALES}
                cursor={MINIMAP_CURSOR}
                width={minimapSize.width!}
                height={64}
                onCreate={() => setCreated((n) => n + 1)}
              >
                <For each={view().incidents}>
                  {(incident) => (
                    <Band x1={incident.start} x2={incident.end} fill="rgba(239, 68, 68, 0.15)" />
                  )}
                </For>
                <Show when={zoom()}>
                  {(z) => (
                    <>
                      <Band x1={xs()[0]!} x2={z().min} fill="rgba(15, 23, 42, 0.08)" />
                      <Band
                        x1={z().max}
                        x2={xs()[xs().length - 1]!}
                        fill="rgba(15, 23, 42, 0.08)"
                      />
                      <VLine x={z().min} stroke="#2563eb" width={2} />
                      <VLine x={z().max} stroke="#2563eb" width={2} />
                    </>
                  )}
                </Show>
                <Brush onBrush={zoomTo} />
              </SolidUplot>
            </Show>
          </div>
        </div>
      </ResizableFrame>

      <div class="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>✦ Drag across the chart to select a range</span>
        <span>✦ Drag on the minimap to zoom</span>
        <span>✦ Drag the SLO badge</span>
        <span>✦ Click a legend row or a deploy</span>
        <span>✦ Drag the ◢ corner to resize</span>
      </div>

      <Show when={selected()}>
        {(deploy) => (
          <DeployDetails
            deploy={deploy()}
            xs={xs()}
            p95={p95()}
            onClose={() => setSelected(undefined)}
          />
        )}
      </Show>
    </section>
  );
};

const Stat: Component<{ label: string; value: string; tone?: "good" | "bad"; title?: string }> = (
  props,
) => (
  <span
    class="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1"
    title={props.title}
  >
    <span class="text-gray-500">{props.label}</span>
    <strong
      class={[
        "tabular-nums",
        props.tone === "good"
          ? "text-emerald-700"
          : props.tone === "bad"
            ? "text-red-600"
            : "text-gray-900",
      ]}
    >
      {props.value}
    </strong>
  </span>
);

/** Outside the chart: what a clicked deploy did to p95 over the next half hour. */
const DeployDetails: Component<{
  deploy: Deploy;
  xs: ArrayLike<number>;
  p95: ArrayLike<number | null | undefined>;
  onClose: () => void;
}> = (props) => {
  const impact = () => {
    let at = 0;
    while (at < props.xs.length && props.xs[at]! < props.deploy.time) at++;
    const before = props.p95[Math.max(at - 1, 0)] ?? 0;
    let after = before;
    for (let i = at; i < Math.min(at + 30, props.p95.length); i++)
      after = Math.max(after, props.p95[i] ?? 0);
    return { before, after };
  };
  return (
    <div class="mt-4 flex items-start justify-between gap-4 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm">
      <div>
        <div class="font-semibold text-violet-900">{props.deploy.title}</div>
        <div class="text-violet-800">
          Deployed at {clock(props.deploy.time)}. p95 was {impact().before} ms before it and peaked
          at <strong>{impact().after} ms</strong> in the next 30 minutes.
        </div>
      </div>
      <button
        type="button"
        class="text-violet-500 hover:text-violet-800"
        onClick={() => props.onClose()}
      >
        ✕
      </button>
    </div>
  );
};
