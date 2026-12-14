import { Overlay, SolidUplot } from "@dschz/solid-uplot";
import { type Component, createSignal, For, Show } from "solid-js";
import type uPlot from "uplot";

// 24 hours of p95 latency at 5-minute steps, deterministic so the page looks the same each load.
const START = Date.UTC(2026, 11, 1) / 1000;
const STEP = 300;
const xs = Array.from({ length: 288 }, (_, i) => START + i * STEP);
const latency = xs.map((_, i) => {
  const wave = 180 + 60 * Math.sin(i / 20) + 25 * Math.sin(i / 3.7);
  const incident = i >= 150 && i <= 175 ? 220 * Math.sin(((i - 150) / 25) * Math.PI) : 0;
  return Math.round(wave + incident);
});
const data: uPlot.AlignedData = [xs, latency];

type Deploy = { readonly id: string; readonly time: number; readonly title: string };

const deploys: Deploy[] = [
  { id: "d1", time: START + 40 * STEP, title: "api v2.31.0" },
  { id: "d2", time: START + 148 * STEP, title: "api v2.32.0 (cache change)" },
  { id: "d3", time: START + 178 * STEP, title: "api v2.32.1 (rollback)" },
  { id: "d4", time: START + 240 * STEP, title: "web v5.4.0" },
];

const incidents = [{ start: START + 150 * STEP, end: START + 175 * STEP, title: "Cache stampede" }];

export const OverlaysPage: Component = () => {
  const [threshold, setThreshold] = createSignal(300);
  const [selected, setSelected] = createSignal<Deploy>();
  let chart: uPlot | undefined;

  const inView =
    (pos: { scale: (key: string) => { min: number | null; max: number | null } }) =>
    (t: number) => {
      const { min, max } = pos.scale("x");
      return min != null && max != null && t >= min && t <= max;
    };

  return (
    <div class="container mx-auto max-w-6xl p-4">
      <h1 class="mb-2 text-3xl font-bold">Overlays (prototype)</h1>
      <p class="mb-6 text-gray-600">
        Plain Solid components placed by data value with <code>&lt;Overlay&gt;</code>. Drag across
        the chart to zoom, move the threshold slider, click a deploy: everything stays on its data
        point with no uPlot hook code.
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
          series={[{}, { label: "p95 latency (ms)", stroke: "#2563eb", width: 2 }]}
          onCreate={(u) => (chart = u)}
        >
          {/* Behind the series: incident windows */}
          <Overlay layer="under">
            {(pos) => (
              <For each={incidents}>
                {(incident) => (
                  <div
                    class="absolute top-0 h-full bg-red-500/15"
                    style={{
                      left: `${pos.x(incident.start)}px`,
                      width: `${pos.x(incident.end) - pos.x(incident.start)}px`,
                    }}
                  >
                    <span class="absolute top-1 left-1 text-xs font-medium text-red-700">
                      {incident.title}
                    </span>
                  </div>
                )}
              </For>
            )}
          </Overlay>

          {/* Above the series: threshold line and clickable deploy markers */}
          <Overlay>
            {(pos) => (
              <>
                <div
                  class="absolute left-0 w-full border-t-2 border-dashed border-amber-500"
                  style={{ top: `${pos.y(threshold())}px` }}
                >
                  <span class="absolute right-1 -top-5 rounded bg-amber-500 px-1 text-xs text-white">
                    SLO {threshold()} ms
                  </span>
                </div>

                <For each={deploys}>
                  {(deploy) => (
                    <Show when={inView(pos)(deploy.time)}>
                      <div
                        class="absolute top-0 h-full border-l border-gray-400"
                        style={{ left: `${pos.x(deploy.time)}px` }}
                      >
                        <button
                          type="button"
                          title={deploy.title}
                          class={[
                            "absolute bottom-1 -left-3 h-6 w-6 rounded-full border-2 border-violet-600 text-xs font-bold",
                            selected() === deploy
                              ? "bg-violet-600 text-white"
                              : "bg-white text-violet-700",
                          ]}
                          style={{ "pointer-events": "auto" }}
                          // uPlot starts a drag-to-zoom on mousedown; keep clicks on the marker
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={() => setSelected(deploy)}
                        >
                          D
                        </button>
                      </div>
                    </Show>
                  )}
                </For>
              </>
            )}
          </Overlay>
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
