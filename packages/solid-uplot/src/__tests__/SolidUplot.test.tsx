import { captureArtifact } from "@solidjs/diagnostics";
import { cleanup, render, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import type { Component } from "solid-js";
import { createEffect, createSignal, flush, For } from "solid-js";
import uPlot from "uplot";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  createPluginBus,
  type SolidUplotPluginBus,
  type UplotPluginFactory,
} from "../createPluginBus.ts";
import {
  focusSeries,
  type FocusSeriesPluginMessageBus,
  type FocusSeriesPluginOptions,
} from "../plugins/focusSeries.ts";
import { legend, type LegendProps } from "../plugins/legend.tsx";
import { tooltip, type TooltipProps } from "../plugins/tooltip.tsx";
import { SolidUplot } from "../SolidUplot.tsx";

const DEFAULT_DATA: uPlot.AlignedData = [
  [1, 2, 3, 4, 5], // x-values
  [10, 20, 30, 40, 50], // y-values for the first series
];

const DEFAULT_OPTIONS: uPlot.Options = {
  width: 400,
  height: 300,
  series: [
    {},
    {
      label: "Series 1",
      stroke: "red",
    },
  ],
};

describe("COMPONENT: <SolidUplot />", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  test("renders with default props", async () => {
    const onCreateSpy = vi.fn();

    const { container } = render(() => (
      <SolidUplot {...DEFAULT_OPTIONS} data={DEFAULT_DATA} onCreate={onCreateSpy} />
    ));

    await waitFor(() => expect(onCreateSpy).toHaveBeenCalled());

    expect(container.querySelector("div")).not.toBeNull();
  });

  test("renders children inside the container", () => {
    const { getByText } = render(() => (
      <SolidUplot id="test-id" {...DEFAULT_OPTIONS} data={DEFAULT_DATA}>
        <div data-testid="child-element">Child content</div>
      </SolidUplot>
    ));

    expect(getByText("Child content")).toBeInTheDocument();
  });

  test("passes props to the container", () => {
    const { container } = render(() => (
      <SolidUplot
        {...DEFAULT_OPTIONS}
        id="test-id"
        class="test-class"
        style={{ width: "500px", height: "300px" }}
        data={DEFAULT_DATA}
      />
    ));

    const div = container.querySelector("div");

    expect(container.querySelector("#test-id")).toBeInTheDocument();
    expect(container.querySelector(".test-class")).toBeInTheDocument();
    expect(div).toHaveStyle({ width: "500px", height: "300px" });
  });

  test("calls onCreate callback when plot is created", async () => {
    const onCreateMock = vi.fn();

    render(() => <SolidUplot {...DEFAULT_OPTIONS} data={DEFAULT_DATA} onCreate={onCreateMock} />);

    // Chart creation happens after the first settle in Solid 2.0
    await waitFor(() => expect(onCreateMock).toHaveBeenCalledTimes(1));
    expect(onCreateMock).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({
        seriesData: expect.any(Array),
      }),
    );
  });

  test("reactively updates the chart size when width or height changes", async () => {
    let chartInstance: uPlot;
    const onCreateSpy = vi.fn((chart: uPlot) => {
      chartInstance = chart;
    });
    const [dimensions, setDimensions] = createSignal({ width: 400, height: 300 });

    render(() => (
      <SolidUplot
        {...DEFAULT_OPTIONS}
        data={DEFAULT_DATA}
        width={dimensions().width}
        height={dimensions().height}
        onCreate={onCreateSpy}
      />
    ));

    await waitFor(() => expect(chartInstance).toBeDefined());

    expect(chartInstance!.width).toBe(400);
    expect(chartInstance!.height).toBe(300);

    setDimensions({ width: 500, height: 400 }); // Trigger reactive update
    flush();

    expect(chartInstance!.width).toBe(500);
    expect(chartInstance!.height).toBe(400);

    expect(onCreateSpy).toHaveBeenCalledTimes(1);
  });

  test("reactively updates the chart data when data changes", async () => {
    let chartInstance: uPlot;

    const onCreateSpy = vi.fn((chart: uPlot) => {
      chartInstance = chart;
    });

    const [chartData, setChartData] = createSignal<uPlot.AlignedData>(DEFAULT_DATA);

    render(() => <SolidUplot {...DEFAULT_OPTIONS} data={chartData()} onCreate={onCreateSpy} />);

    await waitFor(() => expect(chartInstance).toBeDefined());

    expect(chartInstance!.data).toEqual(DEFAULT_DATA);

    const newData: uPlot.AlignedData = [
      [1, 2, 3, 4, 5],
      [15, 25, 35, 45, 55],
    ];

    setChartData(newData); // Trigger reactive update
    flush();

    expect(chartInstance!.data).toEqual(newData);
  });

  test("reactively applies resetScales option when updating data", async () => {
    let chartInstance: uPlot;

    const onCreateSpy = vi.fn((chart: uPlot) => {
      chartInstance = chart;
    });

    const [chartData, setChartData] = createSignal<uPlot.AlignedData>(DEFAULT_DATA);
    const [resetScales, setResetScales] = createSignal(false);

    render(() => (
      <SolidUplot
        {...DEFAULT_OPTIONS}
        data={chartData()}
        resetScales={resetScales()}
        onCreate={onCreateSpy}
      />
    ));

    await waitFor(() => expect(chartInstance).toBeDefined());

    vi.spyOn(chartInstance!, "setData");

    // New data for the update
    const newData: uPlot.AlignedData = [
      [1, 2, 3, 4, 5],
      [15, 25, 35, 45, 55],
    ];

    setChartData(newData);
    flush();

    expect(chartInstance!.setData).toHaveBeenCalledWith(newData, false);

    setResetScales(true);
    flush();

    expect(chartInstance!.setData).toHaveBeenCalledWith(newData, true);

    expect(onCreateSpy).toHaveBeenCalledTimes(1);
  });

  test("destroys the chart when component is unmounted", async () => {
    let chartInstance: uPlot;

    const onCreateSpy = vi.fn((chart: uPlot) => {
      chartInstance = chart;
    });

    const { unmount } = render(() => (
      <SolidUplot {...DEFAULT_OPTIONS} data={DEFAULT_DATA} onCreate={onCreateSpy} />
    ));

    await waitFor(() => expect(onCreateSpy).toHaveBeenCalled());

    vi.spyOn(chartInstance!, "destroy");

    unmount();

    expect(chartInstance!.destroy).toHaveBeenCalledTimes(1);
  });

  test("creates a new chart when a non-updateable prop changes (e.g. series)", async () => {
    const onCreateSpy = vi.fn();

    const initialSeries = [
      {
        label: "Series 1",
        stroke: "red",
      },
    ] as uPlot.Series[];

    const [data, setData] = createSignal<uPlot.AlignedData>(DEFAULT_DATA);
    const [series, setSeries] = createSignal<uPlot.Series[]>(initialSeries);

    render(() => (
      <SolidUplot {...DEFAULT_OPTIONS} data={data()} series={series()} onCreate={onCreateSpy} />
    ));

    await waitFor(() => expect(onCreateSpy).toHaveBeenCalledTimes(1));

    setData([...DEFAULT_DATA, [5, 15, 25, 35, 45]]);

    setSeries([
      ...initialSeries,
      {
        label: "Series 2",
        stroke: "blue",
      },
    ]);

    await waitFor(() => expect(onCreateSpy).toHaveBeenCalledTimes(2));
  });

  test("plugin factory receives the pluginBus and can set/read data", async () => {
    const bus = createPluginBus<{ testKey?: string }>();
    const normalPluginReadySpy = vi.fn();

    const normalPlugin = {
      hooks: {
        ready: normalPluginReadySpy,
      },
    } as uPlot.Plugin;

    // Plugin factory that sets and reads from the bus
    const pluginFactory = vi.fn(({ bus }) => {
      return {
        hooks: {
          ready: () => {
            bus.setData((s: { testKey?: string }) => {
              s.testKey = "hello-bus";
            });
          },
        },
      };
    });

    render(() => (
      <SolidUplot
        width={200}
        height={100}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "A" }]}
        pluginBus={bus}
        plugins={[normalPlugin, pluginFactory]}
      />
    ));

    await waitFor(() => {
      expect(pluginFactory).toHaveBeenCalled();
      expect(normalPluginReadySpy).toHaveBeenCalled();
    });

    expect(bus.data.testKey).toBe("hello-bus");
  });
});

describe("CURSOR (built in)", () => {
  test("updates bus on pointer events", async () => {
    let uPlotInstance!: uPlot;
    const bus = createPluginBus();

    render(() => (
      <SolidUplot
        width={200}
        height={100}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "A" }]}
        pluginBus={bus}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    // Wait for the chart to be created and the plugin to register
    await waitFor(() => {
      // The cursor plugin should have initialized the bus
      expect(bus.data.cursor).toBeDefined();
    });

    // Find the .over element (uPlot's mouse event layer)
    const over = document.querySelector(".u-over") as HTMLElement;
    expect(over).toBeInTheDocument();

    // Simulate pointerenter
    over.dispatchEvent(new PointerEvent("pointerenter"));
    await waitFor(() => {
      expect(bus.data.cursor?.sourceId).toBe(uPlotInstance.root.id);
    });

    // Simulate pointerleave
    over.dispatchEvent(new PointerEvent("pointerleave"));
    await waitFor(() => {
      expect(bus.data.cursor?.sourceId).toBeUndefined();
    });
  });

  test("a chart joining a shared bus keeps the other charts' cursor state", async () => {
    const bus = createPluginBus();
    const [showSecond, setShowSecond] = createSignal(false);
    let first!: uPlot;
    const chart = (id: string, onCreate?: (u: uPlot) => void) => (
      <SolidUplot
        id={id}
        width={200}
        height={100}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "A" }]}
        pluginBus={bus}
        onCreate={onCreate}
      />
    );

    render(() => (
      <>
        {chart("first", (u) => (first = u))}
        {showSecond() && chart("second")}
      </>
    ));

    await waitFor(() => expect(first).toBeDefined());
    first.setCursor({ left: 10, top: 10 });
    await waitFor(() => expect(bus.data.cursor.state["first"]).toBeDefined());

    setShowSecond(true);
    await waitFor(() => expect(document.querySelectorAll(".uplot")).toHaveLength(2));
    flush();

    expect(bus.data.cursor.state["first"]).toBeDefined();
  });

  test("a bus from createPluginBus always has cursor state", () => {
    expect(createPluginBus().data.cursor).toEqual({ state: {} });
  });

  test("without a pluginBus, each chart gives its plugins its own bus", async () => {
    const buses: SolidUplotPluginBus[] = [];
    const capture: UplotPluginFactory = ({ bus }) => {
      buses.push(bus);
      return { hooks: {} };
    };
    const chart = () => (
      <SolidUplot
        width={200}
        height={100}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "A" }]}
        plugins={[capture]}
      />
    );

    render(() => (
      <>
        {chart()}
        {chart()}
      </>
    ));

    await waitFor(() => expect(buses).toHaveLength(2));
    expect(buses[0]).not.toBe(buses[1]);
    expect(buses[0]!.data.cursor).toEqual({ state: {} });
  });

  test("every plugin's setCursor hook reads the current cursor position", async () => {
    const seen: (number | undefined)[] = [];
    let chart!: uPlot;
    // A user plugin that reads the built-in cursor state without flushing.
    const reader: UplotPluginFactory = ({ bus }) => ({
      hooks: {
        setCursor: (u) => {
          seen.push(bus.data.cursor.state[u.root.id]?.idx);
        },
      },
    });

    render(() => (
      <SolidUplot
        width={400}
        height={200}
        data={[
          [1, 2, 3, 4, 5],
          [10, 20, 30, 40, 50],
        ]}
        series={[{}, { label: "A" }]}
        scales={{ x: { time: false } }}
        plugins={[reader]}
        onCreate={(u) => (chart = u)}
      />
    ));
    await waitFor(() => expect(chart).toBeDefined());

    for (const left of [chart.valToPos(1, "x"), chart.valToPos(4, "x")]) {
      chart.setCursor({ left, top: 10 });
      expect(seen.at(-1)).toBe(chart.cursor.idx);
    }
    expect(seen.slice(-2)).toEqual([0, 3]);
  });

  test("updating a hovered chart's data reports no diagnostics", async () => {
    let chart!: uPlot;
    const [data, setData] = createSignal<uPlot.AlignedData>([
      [1, 2, 3],
      [4, 5, 6],
    ]);

    const { artifact } = await captureArtifact(async () => {
      render(() => (
        <SolidUplot
          width={200}
          height={100}
          data={data()}
          series={[{}, { label: "A" }]}
          plugins={[focusSeries({ pxThreshold: 500 }), tooltip(() => <span>tip</span>)]}
          onCreate={(u) => (chart = u)}
        />
      ));
      await waitFor(() => expect(chart).toBeDefined());
      // Two moves over the same series: focus state updates in place, not as fresh copies.
      chart.over.dispatchEvent(new PointerEvent("pointerenter"));
      chart.setCursor({ left: 50, top: 20 });
      chart.setCursor({ left: 60, top: 20 });
      setData([
        [1, 2, 3, 4],
        [7, 8, 9, 10],
      ]);
      flush();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(chart.data[0]).toHaveLength(4);
    expect(artifact).toHaveNoDiagnostics();
  });

  test("a hovered tooltip shows new values when the data under the cursor changes", async () => {
    let chart!: uPlot;
    const [data, setData] = createSignal<uPlot.AlignedData>([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    const Tip: Component<TooltipProps> = (props) => (
      <span data-testid="tip-value">{props.u.data[1]![props.cursor.idx]}</span>
    );

    render(() => (
      <SolidUplot
        width={200}
        height={100}
        data={data()}
        series={[{}, { label: "A" }]}
        scales={{ x: { time: false } }}
        plugins={[tooltip(Tip)]}
        onCreate={(u) => (chart = u)}
      />
    ));
    await waitFor(() => expect(chart).toBeDefined());

    chart.setCursor({ left: chart.valToPos(2, "x"), top: 10 });
    await waitFor(() =>
      expect(document.querySelector('[data-testid="tip-value"]')).toHaveTextContent("5"),
    );

    // Same x values, so the cursor index is unchanged; only the y values move.
    setData([
      [1, 2, 3],
      [7, 8, 9],
    ]);
    flush();
    await waitFor(() =>
      expect(document.querySelector('[data-testid="tip-value"]')).toHaveTextContent("8"),
    );
  });

  // Solid's dev diagnostics flag a store object replaced by a fresh copy of mostly the same
  // values. Consumers see these in their console, attributed to the chart, so cursor tracking
  // must update its state in place even when nothing reads it.
  test("cursor moves update the bus in place, raising no diagnostics", async () => {
    let chart!: uPlot;
    const bus = createPluginBus();

    const { artifact } = await captureArtifact(async () => {
      render(() => (
        <SolidUplot
          id="in-place"
          width={600}
          height={300}
          data={[
            [1, 2, 3],
            [4, 5, 6],
          ]}
          series={[{}, { label: "A" }]}
          scales={{ x: { time: false } }}
          pluginBus={bus}
          onCreate={(u) => (chart = u)}
        />
      ));
      await waitFor(() => expect(chart).toBeDefined());

      chart.over.dispatchEvent(new MouseEvent("mouseenter"));
      // Vertical moves (same point, new top), then horizontal ones (new point).
      for (const [clientX, clientY] of [
        [200, 50],
        [200, 60],
        [200, 70],
        [300, 70],
        [500, 70],
      ] as const) {
        chart.over.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX, clientY }));
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    });

    expect(bus.data.cursor.state["in-place"]?.position).toEqual({ left: 500, top: 70 });
    expect(artifact).toHaveNoDiagnostics();
  });

  test("a reader of position.left re-runs only when the pointer moves horizontally", async () => {
    let chart!: uPlot;
    const bus = createPluginBus();
    const lefts: (number | undefined)[] = [];

    render(() => {
      createEffect(
        () => bus.data.cursor.state["left-reader"]?.position.left,
        (left) => {
          lefts.push(left);
        },
      );
      return (
        <SolidUplot
          id="left-reader"
          width={600}
          height={300}
          data={[
            [1, 2, 3],
            [4, 5, 6],
          ]}
          series={[{}, { label: "A" }]}
          scales={{ x: { time: false } }}
          pluginBus={bus}
          onCreate={(u) => (chart = u)}
        />
      );
    });
    await waitFor(() => expect(chart).toBeDefined());

    chart.over.dispatchEvent(new MouseEvent("mouseenter"));
    for (const [clientX, clientY] of [
      [200, 50],
      [200, 60],
      [200, 70],
      [200, 80],
      [300, 80],
    ] as const) {
      chart.over.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX, clientY }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    // One run per distinct left: the three vertical moves at x = 200 run nothing.
    expect(lefts.filter((left) => left !== undefined)).toEqual([200, 300]);
  });
});

describe("IDS", () => {
  test("wrapper, tooltip and legend ids derive from the chart id, unique per chart", async () => {
    const bus = createPluginBus();
    const charts: uPlot[] = [];
    const plugins = () => [tooltip(() => <span>tip</span>), legend(() => <span>legend</span>)];

    render(() => (
      <>
        <SolidUplot
          id="sales"
          width={200}
          height={100}
          data={DEFAULT_DATA}
          series={DEFAULT_OPTIONS.series}
          pluginBus={bus}
          plugins={plugins()}
          onCreate={(u) => charts.push(u)}
        />
        <SolidUplot
          width={200}
          height={100}
          data={DEFAULT_DATA}
          series={DEFAULT_OPTIONS.series}
          pluginBus={bus}
          plugins={plugins()}
          onCreate={(u) => charts.push(u)}
        />
      </>
    ));
    await waitFor(() => expect(charts).toHaveLength(2));
    // Both tooltips open at once: the case where fixed ids collided.
    for (const chart of charts) chart.setCursor({ left: 10, top: 10 });
    await waitFor(() => expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(2));

    const generated = charts.find((u) => u.root.id !== "sales")!.root.id;
    expect(generated).not.toBe("");
    for (const id of ["sales", generated]) {
      expect(document.getElementById(`${id}-root`)).toHaveClass("solid-uplot");
      expect(document.getElementById(`${id}-tooltip`)).toHaveAttribute("role", "tooltip");
      expect(document.getElementById(`${id}-legend`)).toHaveAttribute("role", "group");
    }
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("PLUGIN: focusSeries", () => {
  test("focuses series based on cursor proximity", async () => {
    let uPlotInstance!: uPlot;
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();

    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
          [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
          [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26],
          [
            40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220,
            230,
          ],
        ]}
        series={[{}, { label: "Series 1" }, { label: "Series 2" }, { label: "Series 3" }]}
        pluginBus={bus}
        plugins={[focusSeries({ pxThreshold: 500 })]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    const over = document.querySelector(".u-over") as HTMLElement;
    expect(over).toBeInTheDocument();

    await userEvent.hover(over);

    await waitFor(() => {
      expect(bus.data.focusSeries).toBeDefined();
      expect(bus.data.focusSeries?.targets).toHaveLength(3);
      expect(bus.data.focusSeries?.targets[0]).toHaveProperty("label", "Series 1");
    });

    await userEvent.unhover(over);

    await waitFor(() => {
      expect(bus.data.focusSeries).toBeUndefined();
    });
  });

  test("handles cleanup properly", async () => {
    let uPlotInstance!: uPlot;
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    const { unmount } = render(() => (
      <SolidUplot
        width={200}
        height={100}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "Series 1" }]}
        pluginBus={bus}
        plugins={[focusSeries({ pxThreshold: 500 })]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    const over = document.querySelector(".u-over") as HTMLElement;
    expect(over).toBeInTheDocument();

    await userEvent.hover(over);

    await waitFor(() => {
      expect(bus.data.focusSeries).toBeDefined();
    });

    unmount();

    expect(document.querySelector(".u-over")).not.toBeInTheDocument();
  });

  test("plugin factory creates plugin with correct hooks", () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    const plugin = focusSeries()({ bus });

    expect(plugin.hooks).toBeDefined();
    expect(plugin.hooks.ready).toBeDefined();
    expect(plugin.hooks.setCursor).toBeDefined();
    expect(plugin.hooks.destroy).toBeDefined();
  });

  test("plugin updates series alpha based on cursor proximity", async () => {
    let uPlotInstance!: uPlot;
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    const pxThreshold = 5;

    const { container } = render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ]}
        series={[{}, { label: "Series 1" }, { label: "Series 2" }]}
        pluginBus={bus}
        plugins={[focusSeries({ pxThreshold })]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    // Mock cursor data near Series 1's data point
    const yPos = uPlotInstance.valToPos(5, "y");
    const xPos = uPlotInstance.valToPos(2, "x");

    // Set cursor data in bus
    bus.setData((s) => {
      s.cursor = {
        sourceId: uPlotInstance.root.id,
        state: {
          [uPlotInstance.root.id]: {
            plotId: uPlotInstance.root.id,
            idx: 1,
            xValue: 2,
            visible: true,
            position: { top: yPos, left: xPos },
          },
        },
      };
    });
    flush();

    // Get the over element
    const over = container.querySelector(".u-over") as HTMLElement;
    expect(over).toBeInTheDocument();

    await userEvent.hover(over);
    expect(bus.data.focusSeries).toBeDefined();
    expect(bus.data.focusSeries?.targets).toHaveLength(0);

    const series1 = uPlotInstance.series[1];
    const series2 = uPlotInstance.series[2];
    expect(series1?.alpha).toBe(1);
    expect(series2?.alpha).toBe(1);

    await userEvent.unhover(over);

    await waitFor(() => {
      expect(bus.data.focusSeries).toBeUndefined();
    });
  });
});

// Hover is the hot path: every canvas paint redraws every series, axis and grid line. These
// tests count real paints (uPlot's `draw` hook) while the pointer moves, and pin uPlot's own
// focus behavior: repaint when the focused series change, never otherwise.
describe("PLUGIN: focusSeries paints", () => {
  afterEach(() => {
    cleanup();
  });

  // Three flat series on a fixed 0–100 scale: the pointer's distance to each series is the
  // same at every x, so a horizontal move keeps (or never gains) focus.
  const S1 = 10;
  const S2 = 50;
  const BETWEEN = 30; // 20 units from S1 and S2: ~50px on this chart, far past pxThreshold 5

  const renderFlatChart = async (
    bus = createPluginBus<FocusSeriesPluginMessageBus>(),
    options: FocusSeriesPluginOptions = {},
  ) => {
    let u!: uPlot;
    let paints = 0;

    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3, 4, 5],
          [S1, S1, S1, S1, S1],
          [S2, S2, S2, S2, S2],
          [90, 90, 90, 90, 90],
        ]}
        series={[{}, { label: "S1" }, { label: "S2" }, { label: "S3" }]}
        scales={{ x: { time: false }, y: { range: [0, 100] } }}
        pluginBus={bus}
        plugins={[
          focusSeries({ pxThreshold: 5, ...options }),
          {
            hooks: {
              draw: () => {
                paints++;
              },
            },
          },
        ]}
        onCreate={(chart) => {
          u = chart;
        }}
      />
    ));

    await waitFor(() => expect(u).toBeDefined());
    await settle();

    return { u: () => u, paints: () => paints };
  };

  // uPlot commits redraws on a microtask, and Solid commits bus writes on one.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  const enter = async (u: uPlot) => {
    u.over.dispatchEvent(new MouseEvent("pointerenter"));
    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    await settle();
  };

  const leave = async (u: uPlot) => {
    u.over.dispatchEvent(new MouseEvent("pointerleave"));
    u.over.dispatchEvent(new MouseEvent("mouseleave"));
    await settle();
  };

  /** Move to data index `x` (1–5), 1px below the y of `value`. jsdom's over rect is at 0,0. */
  const moveTo = async (u: uPlot, x: number, value: number) => {
    u.over.dispatchEvent(
      new MouseEvent("mousemove", {
        bubbles: true,
        clientX: u.valToPos(x, "x"),
        clientY: u.valToPos(value, "y") + 1,
      }),
    );
    await settle();
  };

  const alphas = (u: uPlot) => u.series.slice(1).map((s) => s.alpha);

  test("moving along one series paints once, when focus starts", async () => {
    const chart = await renderFlatChart();
    await enter(chart.u());
    const before = chart.paints();

    for (const x of [1, 2, 3, 4, 5]) await moveTo(chart.u(), x, S1);

    expect(chart.paints() - before).toBe(1);
    expect(alphas(chart.u())).toEqual([1, 0.1, 0.1]);
  });

  test("moving where no series is in range never paints", async () => {
    const chart = await renderFlatChart();
    await enter(chart.u());
    const before = chart.paints();

    for (const x of [1, 2, 3, 4, 5]) await moveTo(chart.u(), x, BETWEEN);

    expect(chart.paints() - before).toBe(0);
    expect(alphas(chart.u())).toEqual([1, 1, 1]);
  });

  test("paints once per focus change, and once more on leave to restore every series", async () => {
    const chart = await renderFlatChart();
    await enter(chart.u());
    const before = chart.paints();

    for (const x of [1, 2]) await moveTo(chart.u(), x, S1);
    for (const x of [3, 4]) await moveTo(chart.u(), x, S2);
    expect(chart.paints() - before).toBe(2);
    expect(alphas(chart.u())).toEqual([0.1, 1, 0.1]);

    await leave(chart.u());
    expect(chart.paints() - before).toBe(3);
    expect(alphas(chart.u())).toEqual([1, 1, 1]);
  });

  test("re-entering on the series focused before leaving dims the others again", async () => {
    const chart = await renderFlatChart();

    await enter(chart.u());
    await moveTo(chart.u(), 1, S1);
    await leave(chart.u());
    expect(alphas(chart.u())).toEqual([1, 1, 1]);

    await enter(chart.u());
    await moveTo(chart.u(), 2, S1);
    expect(alphas(chart.u())).toEqual([1, 0.1, 0.1]);
  });

  test("a chart sharing the bus mirrors every focus change, painting once per change", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    const source = await renderFlatChart(bus);
    const mirror = await renderFlatChart(bus);

    await enter(source.u());
    const before = mirror.paints();

    for (const x of [1, 2, 3]) await moveTo(source.u(), x, S1);
    expect(alphas(mirror.u())).toEqual([1, 0.1, 0.1]);

    for (const x of [4, 5]) await moveTo(source.u(), x, S2);
    expect(alphas(mirror.u())).toEqual([0.1, 1, 0.1]);
    expect(mirror.paints() - before).toBe(2);
  });

  test("a shouldRedrawOnBusUpdate that reads cursor positions re-runs every move, but the mirror paints once", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    const runs: number[] = [];
    const source = await renderFlatChart(bus);
    const mirror = await renderFlatChart(bus, {
      shouldRedrawOnBusUpdate: ({ cursor }) => {
        const left = cursor.sourceId ? cursor.state[cursor.sourceId]?.position.left : undefined;
        if (left != null) runs.push(left);
        return true;
      },
    });

    await enter(source.u());
    const before = mirror.paints();
    for (const x of [1, 2, 3, 4, 5]) await moveTo(source.u(), x, S1);

    // One run per move (the callback read each new position)...
    expect(runs.slice(-5)).toEqual([1, 2, 3, 4, 5].map((x) => source.u().valToPos(x, "x")));
    // ...but focus changed once, so the mirror painted once.
    expect(mirror.paints() - before).toBe(1);
    expect(alphas(mirror.u())).toEqual([1, 0.1, 0.1]);
  });
});

describe("PROP: onCursorMove", () => {
  afterEach(() => {
    cleanup();
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  test("reports the hovered data point on each move, and nothing once the pointer leaves", async () => {
    let u!: uPlot;
    const onCursorMove = vi.fn();

    render(() => (
      <SolidUplot
        id="cursor-move-chart"
        width={600}
        height={300}
        data={[
          [10, 20, 30, 40, 50],
          [1, 2, 3, 4, 5],
        ]}
        series={[{}, { label: "Load", stroke: "red" }]}
        scales={{ x: { time: false } }}
        onCursorMove={onCursorMove}
        onCreate={(chart) => {
          u = chart;
        }}
      />
    ));
    await waitFor(() => expect(u).toBeDefined());

    const moveToX = async (x: number) => {
      u.over.dispatchEvent(
        new MouseEvent("mousemove", { bubbles: true, clientX: u.valToPos(x, "x"), clientY: 50 }),
      );
      await settle();
    };

    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    await moveToX(30);
    await moveToX(50);

    expect(onCursorMove).toHaveBeenCalledTimes(2);
    const [first, second] = onCursorMove.mock.calls.map(([params]) => params);
    expect(first.u).toBe(u);
    expect(first.cursor).toMatchObject({ plotId: "cursor-move-chart", idx: 2, xValue: 30 });
    expect(second.cursor).toMatchObject({ plotId: "cursor-move-chart", idx: 4, xValue: 50 });
    expect(second.seriesData.map((d: { label: string }) => d.label)).toEqual(["Load"]);

    u.over.dispatchEvent(new MouseEvent("mouseleave"));
    await settle();
    expect(onCursorMove).toHaveBeenCalledTimes(2);
  });
});

describe("PLUGIN: legend", () => {
  const MockLegend: Component<LegendProps> = (props) => {
    return (
      <div data-testid="mock-legend">
        <For each={props.seriesData}>
          {(series) => <div data-testid={`legend-item-${series.label}`}>{series.label}</div>}
        </For>
      </div>
    );
  };

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 100,
      height: 50,
      top: 0,
      left: 0,
      right: 100,
      bottom: 50,
      x: 0,
      y: 0,
      toJSON: () => {},
    });
  });

  test("renders legend with series data", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    let uPlotInstance!: uPlot;

    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3],
          [4, 5, 6],
          [7, 8, 9],
        ]}
        series={[{}, { label: "Series 1" }, { label: "Series 2" }]}
        pluginBus={bus}
        plugins={[legend(MockLegend)]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    const legendContainer = document.querySelector(`#${uPlotInstance.root.id}-legend`);
    expect(legendContainer).toBeInTheDocument();

    // Check if legend items are rendered
    expect(document.querySelector('[data-testid="legend-item-Series 1"]')).toBeInTheDocument();
    expect(document.querySelector('[data-testid="legend-item-Series 2"]')).toBeInTheDocument();
  });

  test("positions legend according to placement prop", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    let uPlotInstance!: uPlot;

    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "Series 1" }]}
        pluginBus={bus}
        plugins={[legend(MockLegend, { placement: "top-right" })]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    const legendContainer = document.querySelector(
      `#${uPlotInstance.root.id}-legend`,
    ) as HTMLElement;
    expect(legendContainer).toBeInTheDocument();
  });

  test("cleans up legend on unmount", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    let uPlotInstance!: uPlot;

    const { unmount } = render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "Series 1" }]}
        pluginBus={bus}
        plugins={[legend(MockLegend)]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    expect(document.querySelector(`#${uPlotInstance.root.id}-legend`)).toBeInTheDocument();

    unmount();

    expect(document.querySelector(`#${uPlotInstance.root.id}-legend`)).not.toBeInTheDocument();
  });

  test("applies custom styles to legend container", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    let uPlotInstance!: uPlot;

    const customStyle = {
      padding: "10px",
      width: "200px",
      height: "100px",
    };

    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "Series 1" }]}
        pluginBus={bus}
        plugins={[legend(MockLegend, { style: customStyle })]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => {
      expect(uPlotInstance).toBeDefined();
    });

    const legendContainer = document.querySelector(
      `#${uPlotInstance.root.id}-legend`,
    ) as HTMLElement;
    await waitFor(() => {
      expect(legendContainer).toBeInTheDocument();
    });

    expect(legendContainer).toHaveStyle({
      position: "absolute",
      "z-index": "10",
      "pointer-events": "none",
      padding: "10px",
    });
  });

  test("applies default positioning styles", async () => {
    const bus = createPluginBus<FocusSeriesPluginMessageBus>();
    let uPlotInstance!: uPlot;

    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={[
          [1, 2, 3],
          [4, 5, 6],
        ]}
        series={[{}, { label: "Series 1" }]}
        pluginBus={bus}
        plugins={[legend(MockLegend)]}
        onCreate={(chart) => {
          uPlotInstance = chart;
        }}
      />
    ));

    await waitFor(() => expect(uPlotInstance).toBeDefined());

    const legendContainer = document.querySelector(
      `#${uPlotInstance.root.id}-legend`,
    ) as HTMLElement;

    await waitFor(() => expect(legendContainer).toBeInTheDocument());

    expect(legendContainer).toHaveStyle({
      position: "absolute",
      "z-index": "10",
      "pointer-events": "none",
    });
  });
});
