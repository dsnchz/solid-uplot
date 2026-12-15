import { LoadingOverlay, SolidUplot, useUplot } from "@dschz/solid-uplot";
import { type Component, createMemo, createSignal, For, latest } from "solid-js";
import type uPlot from "uplot";

type Range = "1h" | "6h" | "24h";
type Response = { readonly labels: string[]; readonly data: uPlot.AlignedData };

const RANGES: Record<Range, number> = { "1h": 60, "6h": 360, "24h": 1440 };
const START = Date.UTC(2026, 11, 1) / 1000;

/** A pretend API: the series labels and the points for a range, after `latencyMs`. */
const fetchLatency = (range: Range, latencyMs: number): Promise<Response> => {
  const minutes = RANGES[range];
  const step = Math.max(1, Math.round(minutes / 240));
  const xs: number[] = [];
  const p50: number[] = [];
  const p95: number[] = [];
  for (let m = 0; m <= minutes; m += step) {
    xs.push(START + m * 60);
    const wave = Math.sin(m / 37) * 20 + Math.sin(m / 9) * 6;
    p50.push(Math.round(90 + wave));
    p95.push(Math.round(180 + wave * 2.2));
  }
  const response: Response = { labels: ["p50", "p95"], data: [xs, p50, p95] };
  return new Promise((resolve) => setTimeout(() => resolve(response), latencyMs));
};

const COLORS = ["#2563eb", "#f59e0b"];

/** A child that reads the chart's async status: the header dims while a refetch is in flight. */
const Header: Component<{ readonly range: Range }> = (props) => {
  const { status } = useUplot();
  return (
    <div class="mb-2 flex items-baseline gap-3">
      <h2 class={["text-lg font-semibold", status() === "updating" && "opacity-50"]}>
        Request latency, last {props.range}
      </h2>
      <span class="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-600">
        status(): {status()}
      </span>
    </div>
  );
};

const Spinner: Component = () => (
  <div class="flex flex-col items-center gap-2 rounded-lg bg-white/80 px-4 py-3 shadow">
    <div class="h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
    <span class="text-xs text-gray-600">Loading…</span>
  </div>
);

const UpdatingBadge: Component = () => (
  <span class="absolute top-2 right-2 rounded-full bg-blue-600 px-2 py-0.5 text-xs text-white shadow">
    Updating…
  </span>
);

export const AsyncDataPage: Component = () => {
  const [range, setRange] = createSignal<Range>("1h");
  const [latency, setLatency] = createSignal(1200);
  const [delay, setDelay] = createSignal(200);
  const [chartsCreated, setChartsCreated] = createSignal(0);

  // One request per range; the series and the data both come from its response.
  const response = createMemo(() => fetchLatency(range(), latency()));

  return (
    <div class="container mx-auto max-w-6xl p-4">
      <h1 class="mb-2 text-3xl font-bold">Async Data</h1>
      <p class="mb-6 text-gray-600">
        The chart takes the pending response straight in: <code>series</code> and <code>data</code>{" "}
        are derived from the same request. <code>&lt;LoadingOverlay&gt;</code> covers the chart
        while it loads (the reserved box first, since the series come from the response too) and
        shows a badge over the previous data while a new range loads. Changing the range refetches;
        the series it re-derives are unchanged, so the chart is kept, not rebuilt.
      </p>

      <div class="mb-4 flex flex-wrap items-center gap-6 text-sm">
        <div class="flex gap-1">
          <For each={Object.keys(RANGES) as Range[]}>
            {(r) => (
              <button
                type="button"
                class={[
                  "rounded border px-3 py-1",
                  // latest(): the range just picked. range() stays on the one the chart shows
                  // until its data lands (Solid holds the change meanwhile).
                  latest(range) === r
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-gray-300 bg-white hover:bg-gray-50",
                ]}
                onClick={() => setRange(r)}
              >
                {r}
              </button>
            )}
          </For>
        </div>
        <label class="flex items-center gap-2">
          API latency: <strong class="w-16">{latency()} ms</strong>
          <input
            type="range"
            min="0"
            max="3000"
            step="50"
            value={latency()}
            onInput={(e) => setLatency(Number(e.currentTarget.value))}
          />
        </label>
        <label class="flex items-center gap-2">
          <input
            type="checkbox"
            checked={delay() > 0}
            onChange={(e) => setDelay(e.currentTarget.checked ? 200 : 0)}
          />
          <code>delay={"{200}"}</code> (fast responses show nothing)
        </label>
        <span class="text-gray-500">
          charts created: <strong data-testid="charts-created">{chartsCreated()}</strong>
        </span>
      </div>

      <div class="rounded-lg border border-gray-200 bg-white p-4">
        <SolidUplot
          width={940}
          height={360}
          series={[
            {},
            ...response().labels.map((label, i) => ({ label, stroke: COLORS[i], width: 2 })),
          ]}
          data={response().data}
          scales={{ y: { range: [0, 300] } }}
          onCreate={() => setChartsCreated((n) => n + 1)}
        >
          <Header range={range()} />
          <LoadingOverlay updating={<UpdatingBadge />} delay={delay()}>
            <Spinner />
          </LoadingOverlay>
        </SolidUplot>
      </div>
    </div>
  );
};
