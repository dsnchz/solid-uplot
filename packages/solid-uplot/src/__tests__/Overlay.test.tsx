import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { Overlay, useChart } from "../chart.tsx";
import { SolidUplot } from "../SolidUplot.tsx";

// x spans exactly the data, 0..10 (no padding), so x = 5 is the middle of the plot and x = 10 its
// right edge, whatever width the plot ends up with. uPlot sets that width on `.u-over` itself.
// The range function passes zooms through (a static `range` would pin x to 0..10).
const DATA: uPlot.AlignedData = [
  [0, 2, 4, 6, 8, 10],
  [10, 20, 30, 40, 50, 60],
];
const SCALES: uPlot.Scales = {
  x: { time: false, range: (_u, min, max) => [min, max] },
  y: { auto: false, range: [0, 100] },
};
const SERIES: uPlot.Series[] = [{}, { label: "A", stroke: "red" }];

// uPlot commits on a microtask and Solid commits on one.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const plotWidth = (u: uPlot) => parseFloat(u.over.style.width);
const plotHeight = (u: uPlot) => parseFloat(u.over.style.height);
const leftOf = (testId: string) =>
  parseFloat(document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!.style.left);

describe("COMPONENT: <Overlay />", () => {
  afterEach(() => {
    cleanup();
  });

  test("places content by data value and follows zoom", async () => {
    let u!: uPlot;
    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <Overlay>
          {(pos) => (
            <>
              <div data-testid="at-5" style={{ left: `${pos.x(5)}px` }} />
              <div data-testid="at-10" style={{ left: `${pos.x(10)}px` }} />
              <div data-testid="y-50" style={{ top: `${pos.y(50)}px` }} />
            </>
          )}
        </Overlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(document.querySelector('[data-testid="at-5"]')).not.toBeNull());

    const width = plotWidth(u);
    expect(width).toBeGreaterThan(0);
    expect(leftOf("at-5")).toBeCloseTo(width / 2, 5);
    expect(leftOf("at-10")).toBeCloseTo(width, 5);
    expect(
      parseFloat(document.querySelector<HTMLElement>('[data-testid="y-50"]')!.style.top),
    ).toBeCloseTo(plotHeight(u) / 2, 5);

    // Zoom to 5..15: x = 5 is now the left edge and x = 10 the middle.
    u.setScale("x", { min: 5, max: 15 });
    await settle();

    expect(leftOf("at-5")).toBeCloseTo(0, 5);
    expect(leftOf("at-10")).toBeCloseTo(width / 2, 5);
  });

  test("follows a resize", async () => {
    let u!: uPlot;
    const [width, setWidth] = createSignal(600);
    render(() => (
      <SolidUplot
        width={width()}
        height={300}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <Overlay>
          {(pos) => (
            <>
              <div data-testid="at-5" style={{ left: `${pos.x(5)}px` }} />
              <div data-testid="size">{`${pos.width}x${pos.height}`}</div>
            </>
          )}
        </Overlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(document.querySelector('[data-testid="at-5"]')).not.toBeNull());
    const before = plotWidth(u);

    setWidth(900);
    await settle();

    const after = plotWidth(u);
    expect(after - before).toBe(300);
    expect(leftOf("at-5")).toBeCloseTo(after / 2, 5);
    expect(document.querySelector('[data-testid="size"]')!.textContent).toBe(
      `${after}x${plotHeight(u)}`,
    );
  });

  test("renders above the series by default and behind them with layer='under', ignoring the pointer", async () => {
    render(() => (
      <SolidUplot width={600} height={300} data={DATA} series={SERIES} scales={SCALES}>
        <Overlay>{() => <span data-testid="over-content" />}</Overlay>
        <Overlay layer="under">{() => <span data-testid="under-content" />}</Overlay>
      </SolidUplot>
    ));
    await waitFor(() =>
      expect(document.querySelector('[data-testid="over-content"]')).not.toBeNull(),
    );

    const overLayer = document.querySelector('[data-testid="over-content"]')!.parentElement!;
    const underLayer = document.querySelector('[data-testid="under-content"]')!.parentElement!;

    expect(overLayer.parentElement).toHaveClass("u-over");
    expect(underLayer.parentElement).toHaveClass("u-under");
    for (const layer of [overLayer, underLayer]) {
      expect(layer.style.pointerEvents).toBe("none");
      expect(layer.style.overflow).toBe("hidden");
      expect(layer.style.inset).toBe("0px");
    }
  });

  test("does not re-run on cursor moves, only on layout changes", async () => {
    let u!: uPlot;
    let runs = 0;
    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <Overlay>
          {(pos) => (
            <div
              data-testid="at-5"
              style={{
                left: `${(() => {
                  runs++;
                  return pos.x(5);
                })()}px`,
              }}
            />
          )}
        </Overlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(document.querySelector('[data-testid="at-5"]')).not.toBeNull());
    await settle();
    const before = runs;

    u.over.dispatchEvent(new MouseEvent("mouseenter"));
    for (const clientX of [50, 100, 150, 200, 250]) {
      u.over.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX, clientY: 50 }));
      await settle();
    }
    expect(u.cursor.idx).not.toBeNull(); // the moves landed on the chart
    expect(runs).toBe(before);

    u.setScale("x", { min: 2, max: 12 });
    await settle();
    expect(runs).toBe(before + 1);
  });

  test("moves to the new chart when the chart is recreated, keeping its content", async () => {
    const created: uPlot[] = [];
    const [scales, setScales] = createSignal(SCALES);
    let contentRenders = 0;
    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={DATA}
        series={SERIES}
        scales={scales()}
        onCreate={(c) => created.push(c)}
      >
        <Overlay>
          {(pos) => {
            contentRenders++;
            return <div data-testid="at-5" style={{ left: `${pos.x(5)}px` }} />;
          }}
        </Overlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(document.querySelector('[data-testid="at-5"]')).not.toBeNull());

    // `scales` is a "new chart" option: this recreates uPlot with x fixed to 0..20, where x = 5
    // sits at a quarter of the plot (half on the old chart).
    setScales({ ...SCALES, x: { time: false, auto: false, range: [0, 20] } });
    await waitFor(() => expect(created).toHaveLength(2));
    await settle();

    const markers = document.querySelectorAll('[data-testid="at-5"]');
    expect(markers).toHaveLength(1);
    expect(created[1]!.over.contains(markers[0]!)).toBe(true);
    expect(leftOf("at-5")).toBeCloseTo(plotWidth(created[1]!) / 4, 5);
    expect(contentRenders).toBe(1);
  });

  test("useChart() reads the chart inside <SolidUplot> and throws outside it", async () => {
    let seen: uPlot | undefined;
    const Probe = () => {
      const chart = useChart();
      const status = () => {
        seen = chart()?.u;
        return seen ? "ready" : "pending";
      };
      return <span data-testid="probe">{status()}</span>;
    };

    let u!: uPlot;
    render(() => (
      <SolidUplot
        width={600}
        height={300}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <Probe />
      </SolidUplot>
    ));
    await waitFor(() =>
      expect(document.querySelector('[data-testid="probe"]')!.textContent).toBe("ready"),
    );
    expect(seen).toBe(u);

    cleanup();
    expect(() => render(() => <Probe />)).toThrow();
  });
});
