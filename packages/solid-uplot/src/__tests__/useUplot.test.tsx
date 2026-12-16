import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createSignal, Loading } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { Overlay, useUplot } from "../chart.tsx";
import { createPluginBus, type SolidUplotPluginBus } from "../createPluginBus.ts";
import { SolidUplot } from "../SolidUplot.tsx";
import { TooltipOverlay } from "../TooltipOverlay.tsx";

const DATA: uPlot.AlignedData = [
  [0, 1, 2],
  [10, 20, 30],
];
const SERIES: uPlot.Series[] = [{}, { label: "A" }];

const text = (testId: string) =>
  document.querySelector(`[data-testid="${testId}"]`)?.textContent ?? null;

/** Reads the chart while rendering; records every chart it was given. */
const makeReader = () => {
  const seen: uPlot[] = [];
  const Reader = () => {
    const { u } = useUplot();
    const id = () => {
      const current: uPlot = u(); // typed as the instance: never undefined
      seen.push(current);
      return current.root.id;
    };
    return <span data-testid="reader">{id()}</span>;
  };
  return { seen, Reader };
};

const Header = () => <h2 data-testid="header">Revenue</h2>;

// `onCreate` fires right after uPlot is constructed and before readers are given the chart, so
// what is on screen at that instant is what rendered without waiting for the chart.
const atCreate = () => {
  const snapshot: { header?: string | null; reader?: string | null; created: uPlot[] } = {
    created: [],
  };
  const onCreate = (u: uPlot) => {
    if (snapshot.created.length === 0) {
      snapshot.header = text("header");
      snapshot.reader = text("reader");
    }
    snapshot.created.push(u);
  };
  return { snapshot, onCreate };
};
describe("useUplot(): the chart as an async value", () => {
  afterEach(() => {
    cleanup();
  });

  test("a reader waits for the chart, then only ever sees it", async () => {
    const { snapshot, onCreate } = atCreate();
    const { seen, Reader } = makeReader();
    render(() => (
      <SolidUplot
        id="sales"
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        onCreate={onCreate}
      >
        <Reader />
      </SolidUplot>
    ));

    await waitFor(() => expect(text("reader")).toBe("sales"));
    expect(snapshot.reader).toBeNull(); // nothing rendered before the chart existed
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((u) => u === snapshot.created[0])).toBe(true);
  });

  test("children that do not read the chart render before it exists", async () => {
    const { snapshot, onCreate } = atCreate();
    render(() => (
      <SolidUplot width={400} height={200} data={DATA} series={SERIES} onCreate={onCreate}>
        <Header />
      </SolidUplot>
    ));

    await waitFor(() => expect(snapshot.created).toHaveLength(1));
    expect(snapshot.header).toBe("Revenue");
  });

  test("a reader holds back its siblings, unless it has its own <Loading>", async () => {
    const shared = atCreate();
    const sharedReader = makeReader();
    render(() => (
      <SolidUplot width={400} height={200} data={DATA} series={SERIES} onCreate={shared.onCreate}>
        <Header />
        <sharedReader.Reader />
      </SolidUplot>
    ));
    await waitFor(() => expect(text("reader")).not.toBeNull());
    expect(shared.snapshot.header).toBeNull(); // held: same boundary as the waiting reader
    expect(text("header")).toBe("Revenue");
    cleanup();

    const own = atCreate();
    const ownReader = makeReader();
    render(() => (
      <SolidUplot width={400} height={200} data={DATA} series={SERIES} onCreate={own.onCreate}>
        <Header />
        <Loading>
          <ownReader.Reader />
        </Loading>
      </SolidUplot>
    ));
    await waitFor(() => expect(text("reader")).not.toBeNull());
    expect(own.snapshot.header).toBe("Revenue");
    expect(own.snapshot.reader).toBeNull();
  });

  test("an overlay never holds back its siblings", async () => {
    const { snapshot, onCreate } = atCreate();
    render(() => (
      <SolidUplot width={400} height={200} data={DATA} series={SERIES} onCreate={onCreate}>
        <Header />
        <Overlay>{(pos) => <span data-testid="marker">{pos.x(1)}</span>}</Overlay>
      </SolidUplot>
    ));

    await waitFor(() => expect(text("marker")).not.toBeNull());
    expect(snapshot.header).toBe("Revenue");
  });

  test("a <Loading> above the chart does not deadlock it", async () => {
    const created: uPlot[] = [];
    const { Reader } = makeReader();
    render(() => (
      <Loading fallback={<p data-testid="outer-fallback">loading</p>}>
        <SolidUplot
          id="nested"
          width={400}
          height={200}
          data={DATA}
          series={SERIES}
          onCreate={(u) => created.push(u)}
        >
          <Reader />
        </SolidUplot>
      </Loading>
    ));

    await waitFor(() => expect(created).toHaveLength(1));
    await waitFor(() => expect(text("reader")).toBe("nested"));
    expect(text("outer-fallback")).toBeNull();
  });
});

describe("useUplot().data(): the chart's data, reactively", () => {
  afterEach(() => {
    cleanup();
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  test("follows the data prop, in-place updates, and not cursor moves", async () => {
    let u!: uPlot;
    let runs = 0;
    const [data, setData] = createSignal<uPlot.AlignedData>([
      [0, 1, 2],
      [10, 20, 30],
    ]);
    const FirstValue = () => {
      const { data } = useUplot();
      const first = () => {
        runs++;
        return data()[1]![0];
      };
      return <span data-testid="first">{first()}</span>;
    };

    render(() => (
      <SolidUplot
        width={400}
        height={200}
        data={data()}
        series={SERIES}
        scales={{ x: { time: false } }}
        onCreate={(c) => (u = c)}
      >
        <Loading>
          <FirstValue />
        </Loading>
      </SolidUplot>
    ));
    await waitFor(() => expect(text("first")).toBe("10"));

    // A new data prop.
    setData([
      [0, 1, 2],
      [99, 20, 30],
    ]);
    await waitFor(() => expect(text("first")).toBe("99"));

    // Streaming in place: same arrays, mutated, handed back to uPlot.
    (u.data[1] as number[])[0] = 7;
    u.setData(u.data);
    await waitFor(() => expect(text("first")).toBe("7"));

    // Cursor moves call no setData: no re-run.
    const before = runs;
    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    for (const clientX of [50, 150, 250]) {
      u.over.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX, clientY: 50 }));
      await settle();
    }
    expect(runs).toBe(before);
  });

  test("a hovered value updates when the data under the cursor changes", async () => {
    let u!: uPlot;
    const [data, setData] = createSignal<uPlot.AlignedData>([
      [0, 1, 2],
      [10, 20, 30],
    ]);
    // The live-legend pattern: the index comes from the bus, the value from data().
    const Hovered = () => {
      const { u, data, bus } = useUplot();
      const value = () => {
        const idx = bus.data.cursor.state[u().root.id]?.idx;
        return idx == null ? "--" : String(data()[1]![idx]);
      };
      return <span data-testid="hovered">{value()}</span>;
    };

    render(() => (
      <SolidUplot
        width={400}
        height={200}
        data={data()}
        series={SERIES}
        scales={{ x: { time: false } }}
        onCreate={(c) => (u = c)}
      >
        <Overlay>
          <Hovered />
        </Overlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(text("hovered")).toBe("--"));

    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    u.over.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, clientX: u.valToPos(1, "x"), clientY: 50 }),
    );
    await waitFor(() => expect(text("hovered")).toBe("20"));

    // Same index under the cursor, new value there.
    setData([
      [0, 1, 2],
      [10, 55, 30],
    ]);
    await waitFor(() => expect(text("hovered")).toBe("55"));
  });
});

describe("useUplot(): destructured once, correct for the component's lifetime", () => {
  afterEach(() => {
    cleanup();
  });

  test("bus does not wait for the chart", async () => {
    const { snapshot, onCreate } = atCreate();
    const Source = () => {
      const { bus } = useUplot();
      return <span data-testid="reader">source: {bus.data.cursor.sourceId ?? "none"}</span>;
    };
    render(() => (
      <SolidUplot width={400} height={200} data={DATA} series={SERIES} onCreate={onCreate}>
        <Source />
      </SolidUplot>
    ));

    await waitFor(() => expect(snapshot.created).toHaveLength(1));
    expect(snapshot.reader).toBe("source: none"); // rendered before the chart existed
  });

  test("bus follows a change of the pluginBus prop", async () => {
    type Marked = { marker?: string };
    const busA = createPluginBus<Marked>();
    const busB = createPluginBus<Marked>();
    busA.setData((s) => {
      s.marker = "from A";
    });
    busB.setData((s) => {
      s.marker = "from B";
    });
    const [bus, setBus] = createSignal(busA);
    let destructured!: SolidUplotPluginBus<Marked>;
    const Marker = () => {
      const { bus } = useUplot<Marked>();
      destructured = bus;
      return <span data-testid="marker">{bus.data.marker}</span>;
    };
    render(() => (
      <SolidUplot width={400} height={200} data={DATA} series={SERIES} pluginBus={bus()}>
        <Marker />
      </SolidUplot>
    ));
    await waitFor(() => expect(text("marker")).toBe("from A"));

    setBus(busB);
    await waitFor(() => expect(text("marker")).toBe("from B"));

    // Writes go to the current bus too.
    destructured.setData((s) => {
      s.marker = "written";
    });
    await waitFor(() => expect(text("marker")).toBe("written"));
    expect(busB.data.marker).toBe("written");
    expect(busA.data.marker).toBe("from A");
  });

  test("u follows a recreated chart", async () => {
    const created: uPlot[] = [];
    const seen: uPlot[] = [];
    const [scales, setScales] = createSignal<uPlot.Scales>({ x: { time: false } });
    const Instance = () => {
      const { u } = useUplot();
      return <span data-testid="reader">{(seen.push(u()), "ready")}</span>;
    };
    render(() => (
      <SolidUplot
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        scales={scales()}
        onCreate={(c) => created.push(c)}
      >
        <Instance />
      </SolidUplot>
    ));
    await waitFor(() => expect(seen).toContain(created[0]));

    setScales({ x: { time: false, auto: false, range: [0, 10] } }); // recreates the chart
    await waitFor(() => expect(created).toHaveLength(2));
    await waitFor(() => expect(seen.at(-1)).toBe(created[1]));
  });
});

describe("useUplot().cursor(): this chart's cursor", () => {
  afterEach(() => {
    cleanup();
  });

  // x values differ from the indices, so a reader showing the wrong field is caught.
  const XDATA: uPlot.AlignedData = [
    [10, 20, 30],
    [1, 2, 3],
  ];

  const hover = async (u: uPlot, x: number) => {
    u.over.dispatchEvent(new MouseEvent("pointerenter"));
    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    u.over.dispatchEvent(
      new MouseEvent("mousemove", { bubbles: true, clientX: u.valToPos(x, "x"), clientY: 50 }),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  const leave = async (u: uPlot) => {
    u.over.dispatchEvent(new MouseEvent("pointerleave"));
    u.over.dispatchEvent(new MouseEvent("mouseleave"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  const CursorReader = (props: { readonly testId: string }) => {
    const { cursor } = useUplot();
    const shown = () => {
      const current = cursor();
      return current ? `${current.idx}@${current.xValue}` : "none";
    };
    return <span data-testid={props.testId}>{shown()}</span>;
  };

  test("is the data point under the pointer, and undefined off it", async () => {
    let u!: uPlot;
    render(() => (
      <SolidUplot
        width={400}
        height={200}
        data={XDATA}
        series={SERIES}
        scales={{ x: { time: false } }}
        onCreate={(c) => (u = c)}
      >
        <CursorReader testId="cursor" />
      </SolidUplot>
    ));
    await waitFor(() => expect(text("cursor")).toBe("none"));

    await hover(u, 20);
    expect(text("cursor")).toBe("1@20");

    await hover(u, 30);
    expect(text("cursor")).toBe("2@30");

    await leave(u);
    expect(text("cursor")).toBe("none");
  });

  test("charts sharing a bus each see only their own cursor", async () => {
    const bus = createPluginBus();
    const charts: { a?: uPlot; b?: uPlot } = {};
    const Chart = (props: { readonly id: "a" | "b" }) => (
      <SolidUplot
        id={props.id}
        width={400}
        height={200}
        data={XDATA}
        series={SERIES}
        scales={{ x: { time: false } }}
        pluginBus={bus}
        onCreate={(c) => (charts[props.id] = c)}
      >
        <CursorReader testId={`cursor-${props.id}`} />
      </SolidUplot>
    );
    render(() => (
      <>
        <Chart id="a" />
        <Chart id="b" />
      </>
    ));
    await waitFor(() => expect(text("cursor-b")).toBe("none"));

    await hover(charts.a!, 30);
    expect(text("cursor-a")).toBe("2@30");
    expect(text("cursor-b")).toBe("none");

    await leave(charts.a!);
    await hover(charts.b!, 10);
    expect(text("cursor-a")).toBe("none");
    expect(text("cursor-b")).toBe("0@10");
  });

  test("tooltip content can read it without props, through show and hide", async () => {
    let u!: uPlot;
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener("error", onError);
    const Tip = () => {
      const { cursor, data } = useUplot();
      return <span data-testid="tip">{data()[1]![cursor()!.idx]}</span>;
    };
    try {
      render(() => (
        <SolidUplot
          width={400}
          height={200}
          data={XDATA}
          series={SERIES}
          scales={{ x: { time: false } }}
          onCreate={(c) => (u = c)}
        >
          <TooltipOverlay>
            <Tip />
          </TooltipOverlay>
        </SolidUplot>
      ));
      await waitFor(() => expect(u).toBeDefined());

      await hover(u, 20);
      expect(text("tip")).toBe("2");
      await hover(u, 30);
      expect(text("tip")).toBe("3");

      await leave(u);
      expect(text("tip")).toBeNull();
      await hover(u, 10);
      expect(text("tip")).toBe("1");
      expect(errors).toEqual([]);
    } finally {
      window.removeEventListener("error", onError);
    }
  });
});
