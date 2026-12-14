import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { Loading } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { Overlay, type UplotChart, useChart } from "../chart.tsx";
import { SolidUplot } from "../SolidUplot.tsx";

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
    const chart = useChart();
    const id = () => {
      const current: UplotChart = chart(); // typed as the chart: never undefined
      seen.push(current.u);
      return current.u.root.id;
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
describe("useChart(): the chart as an async value", () => {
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
