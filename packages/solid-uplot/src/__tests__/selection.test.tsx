import { captureArtifact } from "@solidjs/diagnostics";
import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createSignal, flush, Show } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useUplot } from "../chart.tsx";
import { createPluginBus } from "../createPluginBus.ts";
import { SolidUplot } from "../SolidUplot.tsx";

// x runs 0..100 on a fixed scale, so pixel positions come from known values.
const DATA: uPlot.AlignedData = [
  [0, 25, 50, 75, 100],
  [10, 20, 30, 40, 50],
];
const SERIES: uPlot.Series[] = [{}, { label: "A" }];
const X_SCALE = { x: { time: false, auto: false, range: [0, 100] as [number, number] } };
const SELECT_ONLY = { drag: { x: true, y: false, setScale: false } };

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * jsdom's rects are 0, so a client coordinate is a plot coordinate. A move carries a movement:
 * while a button is down, uPlot ignores moves without one (a workaround for a stray Chrome event),
 * and jsdom reports 0 unless told otherwise.
 */
const at = (u: uPlot, x: number, y = 50) => ({
  bubbles: true,
  clientX: u.valToPos(x, "x"),
  clientY: y,
  movementX: 1,
});

/** Presses at `from`, moves through `through`, and leaves the button down. */
const press = async (u: uPlot, from: number, through: number[], y?: [number, number]) => {
  u.over.dispatchEvent(new MouseEvent("mouseenter"));
  u.over.dispatchEvent(new MouseEvent("mousedown", at(u, from, y?.[0])));
  for (const x of through) u.over.dispatchEvent(new MouseEvent("mousemove", at(u, x, y?.[1])));
  await tick();
};

const release = async (u: uPlot, x: number, y?: number) => {
  document.dispatchEvent(new MouseEvent("mouseup", at(u, x, y)));
  await tick();
};

const drag = async (u: uPlot, from: number, to: number) => {
  await press(u, from, [to]);
  await release(u, to);
};

/** Shows the selection as `min-max` (rounded) plus `…` while dragging, or `none`. */
const SelectionReader = (props: { readonly testId?: string }) => {
  const { selection } = useUplot();
  const shown = () => {
    const current = selection();
    if (!current) return "none";
    return `${Math.round(current.x.min)}-${Math.round(current.x.max)}${current.dragging ? "…" : ""}`;
  };
  return <span data-testid={props.testId ?? "selection"}>{shown()}</span>;
};

describe("useUplot().selection(): the drag-select rectangle as state", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const renderChart = (cursor: uPlot.Cursor = SELECT_ONLY, scales: uPlot.Scales = X_SCALE) => {
    const created: uPlot[] = [];
    const result = render(() => (
      <SolidUplot
        data={DATA}
        series={SERIES}
        width={500}
        height={300}
        scales={scales}
        cursor={cursor}
        onCreate={(u) => created.push(u)}
      >
        <SelectionReader />
      </SolidUplot>
    ));
    const text = () => result.getByTestId("selection").textContent;
    return { created, text, ...result };
  };

  test("follows a drag live, then holds the released range", async () => {
    const { created, text } = renderChart();
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    expect(text()).toBe("none");

    await press(u, 25, [50]);
    await waitFor(() => expect(text()).toBe("25-50…"));
    u.over.dispatchEvent(new MouseEvent("mousemove", at(u, 75)));
    await waitFor(() => expect(text()).toBe("25-75…"));

    await release(u, 75);
    await waitFor(() => expect(text()).toBe("25-75"));
    expect(u.select.width).toBeGreaterThan(0);
  });

  test("plain hovering leaves it undefined", async () => {
    const { created, text } = renderChart();
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    for (const x of [10, 40, 80]) u.over.dispatchEvent(new MouseEvent("mousemove", at(u, x)));
    await tick();
    expect(text()).toBe("none");
  });

  test("a drag that zooms (uPlot's default) leaves no selection behind", async () => {
    // An auto-ranged x scale (the data spans 0..100): a fixed `range` would refuse the zoom.
    const { created, text } = renderChart({ drag: { x: true, y: false } }, { x: { time: false } });
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;

    await press(u, 25, [75]);
    await waitFor(() => expect(text()).toBe("25-75…"));
    await release(u, 75);
    await waitFor(() => expect(u.scales["x"]!.min).toBeCloseTo(25, 0));
    expect(text()).toBe("none");
  });

  test("a double-click (uPlot's zoom reset) clears it", async () => {
    const { created, text } = renderChart();
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    await drag(u, 25, 75);
    await waitFor(() => expect(text()).toBe("25-75"));

    u.over.dispatchEvent(new MouseEvent("dblclick", at(u, 50)));
    await waitFor(() => expect(text()).toBe("none"));
    expect(u.select.width).toBe(0);
  });

  test("clearSelection() clears the state and the drawn rectangle", async () => {
    let clear!: () => void;
    const Clearer = () => {
      clear = useUplot().clearSelection;
      return null;
    };
    const created: uPlot[] = [];
    const { getByTestId } = render(() => (
      <SolidUplot
        data={DATA}
        series={SERIES}
        width={500}
        height={300}
        scales={X_SCALE}
        cursor={SELECT_ONLY}
        onCreate={(u) => created.push(u)}
      >
        <SelectionReader />
        <Clearer />
      </SolidUplot>
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    await drag(u, 25, 75);
    await waitFor(() => expect(getByTestId("selection").textContent).toBe("25-75"));

    clear();
    await waitFor(() => expect(getByTestId("selection").textContent).toBe("none"));
    expect(u.select.width).toBe(0);
  });

  test("zooming to the selection, then clearing it in the same handler, leaves nothing drawn", async () => {
    let api!: ReturnType<typeof useUplot>;
    const Api = () => {
      api = useUplot();
      return null;
    };
    const created: uPlot[] = [];
    const { getByTestId } = render(() => (
      <SolidUplot
        data={DATA}
        series={SERIES}
        width={500}
        height={300}
        scales={{ x: { time: false } }}
        cursor={SELECT_ONLY}
        onCreate={(u) => created.push(u)}
      >
        <SelectionReader />
        <Api />
      </SolidUplot>
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    await drag(u, 25, 75);
    await waitFor(() => expect(getByTestId("selection").textContent).toBe("25-75"));

    // A "Zoom in" button: uPlot applies the scale on a microtask, after the clear.
    const current = api.selection()!;
    api.u().setScale("x", { min: current.x.min, max: current.x.max });
    api.clearSelection();
    await tick();
    expect(u.scales["x"]!.min).toBeCloseTo(25, 0);
    expect(getByTestId("selection").textContent).toBe("none");
    expect(u.select.width).toBe(0);
  });

  test("a drag shorter than cursor.drag.dist selects nothing", async () => {
    const { created, text } = renderChart({
      drag: { x: true, y: false, setScale: false, dist: 40 },
    });
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    await press(u, 50, [52]); // a few px, under the 40 px threshold
    await release(u, 52);
    expect(text()).toBe("none");
  });

  test("a resize keeps the data range and redraws the rectangle over it", async () => {
    const bus = createPluginBus();
    const created: uPlot[] = [];
    const [width, setWidth] = createSignal(500);
    const { getByTestId } = render(() => (
      <SolidUplot
        id="resized"
        pluginBus={bus}
        data={DATA}
        series={SERIES}
        width={width()}
        height={300}
        scales={X_SCALE}
        cursor={SELECT_ONLY}
        onCreate={(u) => created.push(u)}
      >
        <SelectionReader />
      </SolidUplot>
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    await drag(u, 25, 75);
    await waitFor(() => expect(getByTestId("selection").textContent).toBe("25-75"));
    const before = { left: u.select.left, width: u.select.width };

    setWidth(900);
    flush();
    await tick();
    expect(getByTestId("selection").textContent).toBe("25-75");
    expect(u.select.left).toBeCloseTo(u.valToPos(25, "x"), 0);
    expect(u.select.width).toBeCloseTo(u.valToPos(75, "x") - u.valToPos(25, "x"), 0);
    expect(u.select.width).toBeGreaterThan(before.width);
    // The state's pixels follow the rectangle (uPlot rescales its own on resize, not ours).
    const state = bus.data.selection.state["resized"]!;
    expect(state.left).toBeCloseTo(u.select.left, 0);
    expect(state.width).toBeCloseTo(u.select.width, 0);
  });

  test("a zoom from code moves the rectangle with the data it covers", async () => {
    // Auto-ranged x (the data spans 0..100), so setScale can change it.
    const { created, text } = renderChart(SELECT_ONLY, { x: { time: false } });
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    await drag(u, 25, 75);
    await waitFor(() => expect(text()).toBe("25-75"));

    u.setScale("x", { min: 0, max: 50 });
    await tick();
    expect(u.scales["x"]!.max).toBe(50);
    expect(text()).toBe("25-75");
    // 25 is now the middle of the plot; 75 lies past its right edge, so the rectangle ends there.
    expect(u.select.left).toBeCloseTo(u.valToPos(25, "x"), 0);
    expect(u.select.left + u.select.width).toBeCloseTo(u.bbox.width / devicePixelRatio, 0);
  });

  test("with drag.y, the y ranges are reported per scale", async () => {
    let seen: { readonly min: number; readonly max: number } | undefined;
    const YReader = () => {
      const { selection } = useUplot();
      return (
        <Show when={selection()?.y?.["y"]}>
          {(range) => {
            seen = range();
            return null;
          }}
        </Show>
      );
    };
    const created: uPlot[] = [];
    render(() => (
      <SolidUplot
        data={DATA}
        series={SERIES}
        width={500}
        height={300}
        scales={{ ...X_SCALE, y: { auto: false, range: [0, 100] } }}
        cursor={{ drag: { x: true, y: true, setScale: false } }}
        onCreate={(u) => created.push(u)}
      >
        <YReader />
      </SolidUplot>
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    // From y = 80 down to y = 20 (pixels grow downwards).
    await press(u, 25, [75], [u.valToPos(80, "y"), u.valToPos(20, "y")]);
    await release(u, 75, u.valToPos(20, "y"));
    await waitFor(() => expect(seen).toBeDefined());
    expect(seen!.min).toBeCloseTo(20, 0);
    expect(seen!.max).toBeCloseTo(80, 0);
  });

  test("charts on one bus keep separate selections", async () => {
    const bus = createPluginBus();
    const created: Record<string, uPlot> = {};
    const Chart = (props: { readonly id: string }) => (
      <SolidUplot
        id={props.id}
        data={DATA}
        series={SERIES}
        width={500}
        height={300}
        scales={X_SCALE}
        cursor={SELECT_ONLY}
        pluginBus={bus}
        onCreate={(u) => (created[props.id] = u)}
      >
        <SelectionReader testId={`selection-${props.id}`} />
      </SolidUplot>
    );
    const { getByTestId } = render(() => (
      <>
        <Chart id="a" />
        <Chart id="b" />
      </>
    ));
    await waitFor(() => expect(created["b"]).toBeDefined());
    await drag(created["a"]!, 25, 75);
    await waitFor(() => expect(getByTestId("selection-a").textContent).toBe("25-75"));
    expect(getByTestId("selection-b").textContent).toBe("none");
    expect(bus.data.selection.state["a"]?.x.min).toBeCloseTo(25, 0);
    expect(bus.data.selection.state["b"]).toBeUndefined();
  });

  test("unmounting the chart removes its entry from a shared bus", async () => {
    const bus = createPluginBus();
    const [shown, setShown] = createSignal(true);
    const created: uPlot[] = [];
    render(() => (
      <Show when={shown()}>
        <SolidUplot
          id="gone"
          data={DATA}
          series={SERIES}
          width={500}
          height={300}
          scales={X_SCALE}
          cursor={SELECT_ONLY}
          pluginBus={bus}
          onCreate={(u) => created.push(u)}
        />
      </Show>
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    await drag(created[0]!, 25, 75);
    await waitFor(() => expect(bus.data.selection.state["gone"]).toBeDefined());

    setShown(false);
    await waitFor(() => expect(bus.data.selection.state["gone"]).toBeUndefined());
  });

  test("hovering without a drag writes nothing beyond the cursor, and raises no diagnostics", async () => {
    const bus = createPluginBus();
    const created: uPlot[] = [];
    const { artifact } = await captureArtifact(async () => {
      render(() => (
        <SolidUplot
          data={DATA}
          series={SERIES}
          width={500}
          height={300}
          scales={X_SCALE}
          cursor={SELECT_ONLY}
          pluginBus={bus}
          onCreate={(u) => created.push(u)}
        />
      ));
      await waitFor(() => expect(created).toHaveLength(1));
      const u = created[0]!;
      const writes = vi.spyOn(bus, "setData");
      u.over.dispatchEvent(new MouseEvent("mouseenter"));
      const moves = [10, 20, 30, 40, 50];
      for (const x of moves) u.over.dispatchEvent(new MouseEvent("mousemove", at(u, x)));
      await tick();
      // One write per move: the cursor's. The selection plugin adds none while no drag is on.
      expect(writes).toHaveBeenCalledTimes(moves.length);
      await drag(u, 25, 75);
    });
    expect(artifact).toHaveNoDiagnostics();
  });
});
