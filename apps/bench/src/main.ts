import { createStream, type Mounted, type MountFn, mountUplot } from "./charts.ts";
import { fromQuery, type RunResult } from "./scenarios.ts";
import { mountSolid } from "./solid.tsx";

const HOVER_WARMUP = 50;
const HOVER_EVENTS = 200;
const MOUNT_WARMUP = 3;
const MOUNT_REPS = 20;
const UPDATE_WARMUP = 20;
const UPDATE_REPS = 100;
const ZOOM_WARMUP = 20;
const ZOOM_REPS = 100;
const FLOOR_REPS = 50;
const WAIT_LIMIT_MS = 5000;

declare global {
  interface Window {
    __bench: { run: () => Promise<RunResult> };
    /** The charts mounted by `?inspect`. */
    __inspect?: Mounted;
  }
}

// A macrotask hop (no setTimeout clamping): by the time it resolves, every microtask queued by
// the measured work, and every microtask those queued, has run — uPlot commits its redraw on a
// microtask and Solid commits store and signal writes on one.
const channel = new MessageChannel();
let wake: () => void = () => {};
channel.port1.onmessage = () => wake();
const macrotask = () =>
  new Promise<void>((resolve) => {
    wake = resolve;
    channel.port2.postMessage(null);
  });

/** Drain queued work, then force the style + layout pass the next frame would pay for. */
const settle = async () => {
  await macrotask();
  void document.documentElement.offsetHeight;
};

const waitFor = async (done: () => boolean) => {
  const start = performance.now();
  while (!done()) {
    if (performance.now() - start > WAIT_LIMIT_MS) throw new Error("bench: timed out waiting");
    await macrotask();
  }
};

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

const measureFloor = async () => {
  const el = document.body.appendChild(document.createElement("div"));
  const samples: number[] = [];
  for (let i = 0; i < FLOOR_REPS; i++) {
    const t0 = performance.now();
    el.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: i, clientY: i }));
    await settle();
    samples.push(performance.now() - t0);
  }
  el.remove();
  return median(samples);
};

const run = async (): Promise<RunResult> => {
  const { lib, scenario } = fromQuery(location.search);
  const mount: MountFn = lib === "uplot" ? mountUplot : mountSolid;
  const container = document.getElementById("root")!;
  const stream = createStream(scenario.series);
  let data = stream.initial();
  let paints = 0;
  const onPaint = () => {
    paints++;
  };
  const samples: number[] = [];

  const mountAndPaint = async () => {
    const m = mount(container, scenario, data, onPaint);
    await waitFor(() => paints >= scenario.charts && m.overs().length === scenario.charts);
    return m;
  };

  if (scenario.family === "mount") {
    let measuredPaints = 0;
    for (let i = 0; i < MOUNT_WARMUP + MOUNT_REPS; i++) {
      paints = 0;
      const t0 = performance.now();
      const m = await mountAndPaint();
      void document.documentElement.offsetHeight;
      if (i >= MOUNT_WARMUP) {
        samples.push(performance.now() - t0);
        measuredPaints += paints;
      }
      m.destroy();
      await settle();
    }
    paints = measuredPaints;
  }

  if (scenario.family === "update") {
    const m = await mountAndPaint();
    let measured = 0;
    for (let i = 0; i < UPDATE_WARMUP + UPDATE_REPS; i++) {
      data = stream.advance(data); // building the next window is the app's cost, not the chart's
      if (i === UPDATE_WARMUP) paints = 0;
      const before = paints;
      const t0 = performance.now();
      m.setData(data);
      await waitFor(() => paints > before);
      void document.documentElement.offsetHeight;
      if (i >= UPDATE_WARMUP) {
        samples.push(performance.now() - t0);
        measured++;
      }
    }
    if (measured !== UPDATE_REPS) throw new Error("bench: update count mismatch");
    m.destroy();
  }

  if (scenario.family === "zoom") {
    const m = await mountAndPaint();
    const u = m.uplots()[0]!;
    let measuredPaints = 0;
    for (let i = 0; i < ZOOM_WARMUP + ZOOM_REPS; i++) {
      // A 200-point window sliding back and forth over the data.
      const min = (i % 60) * 4;
      const before = paints;
      const t0 = performance.now();
      u.setScale("x", { min, max: min + 200 });
      await waitFor(() => paints > before);
      void document.documentElement.offsetHeight;
      if (i >= ZOOM_WARMUP) {
        samples.push(performance.now() - t0);
        measuredPaints += paints - before;
      }
    }
    m.destroy();
    paints = measuredPaints;
  }

  if (scenario.family === "hover") {
    const m = await mountAndPaint();
    const over = m.overs()[0]!;
    const rect = over.getBoundingClientRect();
    const y = rect.top + rect.height / 2;
    const move = (i: number, n: number) =>
      over.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: rect.left + rect.width * (0.02 + (0.96 * i) / (n - 1)),
          clientY: y,
        }),
      );

    over.dispatchEvent(new PointerEvent("pointerenter"));
    over.dispatchEvent(new MouseEvent("mouseenter"));
    await settle();

    for (let i = 0; i < HOVER_WARMUP; i++) {
      move(i, HOVER_WARMUP);
      await settle();
    }

    paints = 0;
    for (let i = 0; i < HOVER_EVENTS; i++) {
      const t0 = performance.now();
      move(i, HOVER_EVENTS);
      await settle();
      samples.push(performance.now() - t0);
    }
    const measuredPaints = paints;

    over.dispatchEvent(new PointerEvent("pointerleave"));
    over.dispatchEvent(new MouseEvent("mouseleave"));
    await settle();
    m.destroy();
    paints = measuredPaints;
  }

  return {
    samples,
    paints,
    floor: await measureFloor(),
    crossOriginIsolated: window.crossOriginIsolated,
  };
};

window.__bench = { run };

// `?inspect`: mount the scenario and leave it on screen, to check it by eye or from a script.
if (new URLSearchParams(location.search).has("inspect")) {
  const { lib, scenario } = fromQuery(location.search);
  const mount: MountFn = lib === "uplot" ? mountUplot : mountSolid;
  window.__inspect = mount(
    document.getElementById("root")!,
    scenario,
    createStream(scenario.series).initial(),
    () => {},
  );
}
