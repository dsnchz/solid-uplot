import { createPluginBus, Overlay, SolidUplot, useUplot } from "@dschz/solid-uplot";
import { type Component, createMemo, For, Show } from "solid-js";
import type uPlot from "uplot";

const CHART_ID = "selection-demo";

// A seeded random walk: the same chart on every visit.
const makeData = (): uPlot.AlignedData => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const xs: number[] = [];
  const ys: number[] = [];
  let value = 50;
  for (let i = 0; i < 300; i++) {
    value = Math.max(5, Math.min(95, value + (random() - 0.5) * 6));
    xs.push(i);
    ys.push(Math.round(value * 10) / 10);
  }
  return [xs, ys];
};

const DATA = makeData();
const SERIES: uPlot.Series[] = [{ label: "t" }, { label: "Latency (ms)", stroke: "#2563eb" }];

// Dragging selects instead of zooming.
const CURSOR: uPlot.Cursor = { drag: { x: true, y: false, setScale: false } };

const bus = createPluginBus();

/** The points inside a selected x range. */
const pointsIn = (data: uPlot.AlignedData, min: number, max: number) => {
  const [xs, ys] = data;
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const y = ys?.[i];
    if (x >= min && x <= max && y != null) points.push({ x, y });
  }
  return points;
};

/** A summary pinned to the selection's right edge, with actions. Reads everything from useUplot(). */
const SelectionSummary: Component = () => {
  const { u, data, selection, clearSelection } = useUplot();
  const stats = createMemo(() => {
    const current = selection();
    if (!current) return undefined;
    const ys = pointsIn(data(), current.x.min, current.x.max).map((p) => p.y);
    if (ys.length === 0) return undefined;
    return {
      count: ys.length,
      avg: ys.reduce((a, b) => a + b, 0) / ys.length,
      max: Math.max(...ys),
    };
  });

  const zoomIn = () => {
    const current = selection();
    if (!current) return;
    u().setScale("x", { min: current.x.min, max: current.x.max });
    clearSelection();
  };

  return (
    // Gated on selection() itself, read through the Show accessor: children never read a cleared
    // selection, even when a zoom and a clear land in the same update.
    <Show when={selection()}>
      {(current) => (
        <div
          class="absolute top-2 rounded-md border border-gray-200 bg-white/95 px-3 py-2 text-xs shadow"
          style={{
            left: `${Math.min(current().left + current().width + 8, 520)}px`,
            "pointer-events": "auto",
          }}
        >
          <div class="font-semibold text-gray-800">
            {stats()?.count ?? 0} points{current().dragging ? "…" : ""}
          </div>
          <div class="text-gray-600">avg {stats()?.avg.toFixed(1) ?? "--"} ms</div>
          <div class="text-gray-600">max {stats()?.max.toFixed(1) ?? "--"} ms</div>
          <Show when={!current().dragging}>
            <div class="mt-2 flex gap-2">
              <button
                class="rounded bg-blue-600 px-2 py-1 text-white hover:bg-blue-700"
                onClick={zoomIn}
              >
                Zoom in
              </button>
              <button
                class="rounded border border-gray-300 px-2 py-1 hover:bg-gray-50"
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

/** Outside the chart: the same selection, read from the shared bus. */
const SelectedRows: Component = () => {
  const points = createMemo(() => {
    const current = bus.data.selection.state[CHART_ID];
    return current ? pointsIn(DATA, current.x.min, current.x.max) : [];
  });
  return (
    <div class="rounded-lg border border-gray-200 bg-white p-4">
      <h3 class="mb-2 text-sm font-semibold text-gray-800">
        Rows in the selection ({points().length})
      </h3>
      <Show
        when={points().length > 0}
        fallback={<p class="text-sm text-gray-500">Drag across the chart to select a range.</p>}
      >
        <div class="max-h-48 overflow-y-auto">
          <table class="w-full text-left text-xs">
            <thead class="text-gray-500">
              <tr>
                <th class="py-1">t</th>
                <th class="py-1">Latency (ms)</th>
              </tr>
            </thead>
            <tbody>
              <For each={points()}>
                {(point) => (
                  <tr class="border-t border-gray-100">
                    <td class="py-1">{point.x}</td>
                    <td class="py-1">{point.y}</td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Show>
    </div>
  );
};

export const SelectionPage: Component = () => (
  <div class="container mx-auto max-w-6xl p-8">
    <h1 class="mb-2 text-3xl font-bold">Selection</h1>
    <p class="mb-6 text-gray-700">
      <code>useUplot().selection()</code> is uPlot's drag-select rectangle as state. With{" "}
      <code>{"cursor={{ drag: { setScale: false } }}"}</code> a drag selects instead of zooming, and
      the app decides what the selection does: here, a summary with a zoom button, and a table
      outside the chart reading the same state from the bus. Double-click resets the zoom and clears
      the selection; resizing the window keeps the selected range.
    </p>
    <div class="mb-6 rounded-lg border border-gray-200 bg-white p-4">
      <SolidUplot
        id={CHART_ID}
        data={DATA}
        series={SERIES}
        scales={{ x: { time: false } }}
        cursor={CURSOR}
        pluginBus={bus}
        width={640}
        height={300}
      >
        <Overlay>
          <SelectionSummary />
        </Overlay>
      </SolidUplot>
    </div>
    <SelectedRows />
  </div>
);
