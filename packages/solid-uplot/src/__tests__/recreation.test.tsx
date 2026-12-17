import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createMemo, createSignal, flush } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test, vi } from "vitest";

import { useUplot } from "../chart.tsx";
import { createPluginBus, type SolidUplotPluginBus } from "../createPluginBus.ts";
import type { OnCursorMoveParams } from "../eventPlugins.ts";
import { focusSeries } from "../plugins/focusSeries.ts";
import { SolidUplot } from "../SolidUplot.tsx";

const DATA: uPlot.AlignedData = [
  [10, 20, 30],
  [1, 2, 3],
  [4, 5, 6],
];

/** Equal series content on every call, as a refetch that changed nothing would derive it. */
const seriesFor = (_version: number): uPlot.Series[] => [
  {},
  { label: "A", stroke: "red" },
  { label: "B", stroke: "blue" },
];

/** Fresh functions on every call: axes written with a helper. */
const makeAxes = (): uPlot.Axis[] => [{ values: (_u, v) => v.map(String) }, {}];

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const hover = async (u: uPlot, x: number) => {
  u.over.dispatchEvent(new MouseEvent("mouseenter"));
  u.over.dispatchEvent(
    new MouseEvent("mousemove", { bubbles: true, clientX: u.valToPos(x, "x"), clientY: 50 }),
  );
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("RECREATION: each prop is compared on its own", () => {
  afterEach(() => {
    cleanup();
  });

  // A prop holding a call compiles to a getter (`get plugins() { return [focusSeries()] }`). Reading
  // every prop in one computation re-ran these getters whenever any other option changed, and
  // their fresh results recreated the chart although nothing about them had changed.

  test("inline plugins={[focusSeries()]} keep the chart when another option re-derives equal", async () => {
    const created: uPlot[] = [];
    const [version, setVersion] = createSignal(0);
    render(() => (
      <SolidUplot
        data={DATA}
        series={seriesFor(version())}
        plugins={[focusSeries()]}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));

    setVersion(1);
    flush();
    await settle();
    expect(created).toHaveLength(1);
  });

  test("an inline pluginBus={createPluginBus()} is created once and keeps its state", async () => {
    const created: uPlot[] = [];
    const busesSeen: SolidUplotPluginBus<{ mark?: number }>[] = [];
    const [version, setVersion] = createSignal(0);
    render(() => (
      <SolidUplot
        data={DATA}
        series={seriesFor(version())}
        pluginBus={createPluginBus<{ mark?: number }>()}
        plugins={[
          ({ bus }) => {
            busesSeen.push(bus as SolidUplotPluginBus<{ mark?: number }>);
            return { hooks: {} };
          },
        ]}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    busesSeen[0]!.setData((s) => {
      s.mark = 7;
    });
    flush();

    setVersion(1);
    flush();
    await settle();
    expect(created).toHaveLength(1);
    expect(busesSeen).toHaveLength(1);
    expect(busesSeen[0]!.data.mark).toBe(7);
  });

  test("plugins and useUplot().bus get the same inline pluginBus", async () => {
    let pluginBus: SolidUplotPluginBus<{ mark?: number }> | undefined;
    const Reader = () => {
      const { bus } = useUplot<{ mark?: number }>();
      return <span data-testid="mark">{String(bus.data.mark)}</span>;
    };
    const { getByTestId } = render(() => (
      <SolidUplot
        data={DATA}
        series={seriesFor(0)}
        pluginBus={createPluginBus<{ mark?: number }>()}
        plugins={[
          ({ bus }) => {
            pluginBus = bus as SolidUplotPluginBus<{ mark?: number }>;
            return { hooks: {} };
          },
        ]}
      >
        <Reader />
      </SolidUplot>
    ));
    await waitFor(() => expect(pluginBus).toBeDefined());
    pluginBus!.setData((s) => {
      s.mark = 3;
    });
    await waitFor(() => expect(getByTestId("mark").textContent).toBe("3"));
  });

  test("axes from a helper returning fresh functions keep the chart", async () => {
    const created: uPlot[] = [];
    const [version, setVersion] = createSignal(0);
    render(() => (
      <SolidUplot
        data={DATA}
        series={seriesFor(version())}
        axes={makeAxes()}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));

    setVersion(1);
    flush();
    await settle();
    expect(created).toHaveLength(1);
  });

  // An async refetch re-runs the chart's config while it is pending, so there every prop the
  // config reads must hold its value on its own.
  const refetching = () => {
    const requests: PromiseWithResolvers<uPlot.Series[]>[] = [];
    const [version, setVersion] = createSignal(0);
    const series = createMemo(() => {
      version();
      const next = Promise.withResolvers<uPlot.Series[]>();
      requests.push(next);
      return next.promise;
    });
    return {
      series,
      answer: (index: number) => requests[index]!.resolve(seriesFor(index)),
      refetch: () => {
        setVersion((v) => v + 1);
        flush();
      },
    };
  };

  test("inline plugins survive an async options refetch that changes nothing", async () => {
    const created: uPlot[] = [];
    let source!: ReturnType<typeof refetching>;
    render(() => {
      source = refetching();
      return (
        <SolidUplot
          data={DATA}
          series={source.series()}
          plugins={[focusSeries()]}
          onCreate={(u) => created.push(u)}
        />
      );
    });
    source.answer(0);
    await waitFor(() => expect(created).toHaveLength(1));

    source.refetch();
    source.answer(1);
    await settle();
    expect(created).toHaveLength(1);
  });

  test("an inline pluginBus survives an async options refetch, with its state", async () => {
    const created: uPlot[] = [];
    const busesSeen: SolidUplotPluginBus<{ mark?: number }>[] = [];
    let source!: ReturnType<typeof refetching>;
    render(() => {
      source = refetching();
      return (
        <SolidUplot
          data={DATA}
          series={source.series()}
          pluginBus={createPluginBus<{ mark?: number }>()}
          plugins={[
            ({ bus }) => {
              busesSeen.push(bus as SolidUplotPluginBus<{ mark?: number }>);
              return { hooks: {} };
            },
          ]}
          onCreate={(u) => created.push(u)}
        />
      );
    });
    source.answer(0);
    await waitFor(() => expect(created).toHaveLength(1));
    busesSeen[0]!.setData((s) => {
      s.mark = 7;
    });
    flush();

    source.refetch();
    source.answer(1);
    await settle();
    expect(created).toHaveLength(1);
    expect(busesSeen.at(-1)!.data.mark).toBe(7);
  });

  test("a real change to another option still recreates the chart", async () => {
    const created: uPlot[] = [];
    const [label, setLabel] = createSignal("A");
    render(() => (
      <SolidUplot
        data={DATA}
        series={[{}, { label: label() }, { label: "B" }]}
        plugins={[focusSeries()]}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));

    setLabel("A2");
    await waitFor(() => expect(created).toHaveLength(2));
    expect(created[1]!.series[1]!.label).toBe("A2");
  });
});

describe("RECREATION: onCursorMove updates in place", () => {
  afterEach(() => {
    cleanup();
  });

  test("swapping the callback keeps the chart; the next move calls only the new one", async () => {
    const created: uPlot[] = [];
    const first = vi.fn<(p: OnCursorMoveParams) => void>();
    const second = vi.fn<(p: OnCursorMoveParams) => void>();
    const [handler, setHandler] = createSignal<(p: OnCursorMoveParams) => void>(() => first); // a function argument computes the value
    render(() => (
      <SolidUplot
        data={DATA}
        series={seriesFor(0)}
        onCursorMove={handler()}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    await hover(created[0]!, 20);
    expect(first.mock.calls.at(-1)?.[0].cursor.xValue).toBe(20);

    setHandler(() => second);
    flush();
    await settle();
    expect(created).toHaveLength(1);

    const firstCalls = first.mock.calls.length;
    await hover(created[0]!, 30);
    expect(second.mock.calls.at(-1)?.[0].cursor.xValue).toBe(30);
    expect(first.mock.calls.length).toBe(firstCalls);
  });

  test("a callback added after mount is called, without recreating the chart", async () => {
    const created: uPlot[] = [];
    const late = vi.fn<(p: OnCursorMoveParams) => void>();
    const [handler, setHandler] = createSignal<((p: OnCursorMoveParams) => void) | undefined>();
    render(() => (
      <SolidUplot
        data={DATA}
        series={seriesFor(0)}
        onCursorMove={handler()}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));

    setHandler(() => late);
    flush();
    await settle();
    await hover(created[0]!, 10);
    expect(created).toHaveLength(1);
    expect(late.mock.calls.at(-1)?.[0].cursor.xValue).toBe(10);
  });
});

describe("RECREATION: series show updates in place", () => {
  afterEach(() => {
    cleanup();
  });

  test("toggling a series' show keeps the chart and follows the prop", async () => {
    const created: uPlot[] = [];
    const [showB, setShowB] = createSignal(true);
    render(() => (
      <SolidUplot
        data={DATA}
        series={[{}, { label: "A" }, { label: "B", show: showB() }]}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    expect(u.series[2]!.show).toBe(true);

    setShowB(false);
    flush();
    await settle();
    expect(created).toHaveLength(1);
    expect(u.series[2]!.show).toBe(false);

    setShowB(true);
    flush();
    await settle();
    expect(created).toHaveLength(1);
    expect(u.series[2]!.show).toBe(true);
  });

  test("a later rebuild is built with the current show, not the one the chart was first built with", async () => {
    const created: uPlot[] = [];
    // Read as uPlot builds it, before anything can patch it afterwards.
    const shownAtCreation: boolean[] = [];
    const [showB, setShowB] = createSignal(true);
    const [max, setMax] = createSignal(100);
    render(() => (
      <SolidUplot
        data={DATA}
        series={[{}, { label: "A" }, { label: "B", show: showB() }]}
        scales={{ y: { auto: false, range: [0, max()] } }}
        onCreate={(u) => {
          created.push(u);
          shownAtCreation.push(u.series[2]!.show!);
        }}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));

    setShowB(false);
    flush();
    await settle();
    setMax(50); // a real change: rebuilds the chart
    await waitFor(() => expect(created).toHaveLength(2));
    expect(shownAtCreation).toEqual([true, false]);
    expect(created[1]!.series[2]!.show).toBe(false);
  });

  test("only series whose prop changed are touched: a series hidden from code stays hidden", async () => {
    const created: uPlot[] = [];
    const [showB, setShowB] = createSignal(true);
    render(() => (
      <SolidUplot
        data={DATA}
        series={[{}, { label: "A" }, { label: "B", show: showB() }]}
        onCreate={(u) => created.push(u)}
      />
    ));
    await waitFor(() => expect(created).toHaveLength(1));
    const u = created[0]!;
    u.setSeries(1, { show: false }); // e.g. a custom legend

    setShowB(false);
    flush();
    await settle();
    expect(created).toHaveLength(1);
    expect(u.series[1]!.show).toBe(false);
    expect(u.series[2]!.show).toBe(false);
  });
});
