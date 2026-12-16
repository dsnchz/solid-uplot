import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createSignal, Show } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { useUplot } from "../chart.tsx";
import * as index from "../index.ts";
import { tooltip } from "../plugins/tooltip.tsx";
import { SolidUplot } from "../SolidUplot.tsx";
import { TooltipOverlay } from "../TooltipOverlay.tsx";

const DATA: uPlot.AlignedData = [
  [0, 1, 2],
  [10, 20, 30],
];
const SERIES: uPlot.Series[] = [{}, { label: "Revenue" }];
const SCALES: uPlot.Scales = { x: { time: false } };

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const byId = (id: string) => document.getElementById(id) as HTMLElement | null;

/** Moves the pointer over data point `x` (jsdom's over rect sits at 0,0). */
const hover = async (u: uPlot, x: number) => {
  u.over.dispatchEvent(new MouseEvent("pointerenter"));
  u.over.dispatchEvent(new MouseEvent("mouseenter"));
  u.over.dispatchEvent(
    new MouseEvent("mousemove", { bubbles: true, clientX: u.valToPos(x, "x"), clientY: 40 }),
  );
  await settle();
};

const leave = async (u: uPlot) => {
  u.over.dispatchEvent(new MouseEvent("pointerleave"));
  u.over.dispatchEvent(new MouseEvent("mouseleave"));
  await settle();
};

describe("COMPONENT: <TooltipOverlay />", () => {
  afterEach(() => {
    cleanup();
  });

  test("shows while the cursor is over a data point, in the chart root, then hides", async () => {
    let u!: uPlot;
    render(() => (
      <SolidUplot
        id="sales"
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <TooltipOverlay>{() => <span data-testid="content">tip</span>}</TooltipOverlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(u).toBeDefined());
    await settle();
    expect(byId("sales-tooltip")).toBeNull();

    await hover(u, 1);
    const root = byId("sales-tooltip")!;
    expect(root).not.toBeNull();
    expect(root).toHaveAttribute("role", "tooltip");
    expect(root).toHaveAttribute("aria-label", "Chart tooltip");
    expect(root.parentElement).toBe(u.root); // not inside the clipped plotting area
    expect(root.style.position).toBe("absolute");
    expect(root.style.pointerEvents).toBe("none");
    expect(root.style.zIndex).toBe("20");

    await leave(u);
    await waitFor(() => expect(byId("sales-tooltip")).toBeNull());
  });

  test("a function child receives the cursor and follows it", async () => {
    let u!: uPlot;
    render(() => (
      <SolidUplot
        id="sales"
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <TooltipOverlay>
          {(cursor) => (
            <span data-testid="content">
              {cursor().idx}:{cursor().xValue}
            </span>
          )}
        </TooltipOverlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(u).toBeDefined());

    await hover(u, 1);
    await waitFor(() =>
      expect(document.querySelector('[data-testid="content"]')?.textContent).toBe("1:1"),
    );
    await hover(u, 2);
    await waitFor(() =>
      expect(document.querySelector('[data-testid="content"]')?.textContent).toBe("2:2"),
    );
  });

  test("plain JSX content reads the chart with useUplot()", async () => {
    let u!: uPlot;
    const Value = () => {
      const { u, data, bus } = useUplot();
      const value = () => {
        const idx = bus.data.cursor.state[u().root.id]?.idx;
        return idx == null ? "--" : String(data()[1]![idx]);
      };
      return <span data-testid="value">{value()}</span>;
    };
    render(() => (
      <SolidUplot
        id="sales"
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <TooltipOverlay>
          <Value />
        </TooltipOverlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(u).toBeDefined());

    await hover(u, 2);
    await waitFor(() =>
      expect(document.querySelector('[data-testid="value"]')?.textContent).toBe("30"),
    );
  });

  test("showing and hiding it leaves the chart alone", async () => {
    const created: uPlot[] = [];
    const [shown, setShown] = createSignal(true);
    render(() => (
      <SolidUplot
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => created.push(c)}
      >
        <Show when={shown()}>
          <TooltipOverlay>{() => <span />}</TooltipOverlay>
        </Show>
      </SolidUplot>
    ));
    await waitFor(() => expect(created).toHaveLength(1));

    setShown(false);
    await settle();
    setShown(true);
    await settle();
    expect(created).toHaveLength(1);
  });

  test("placement, fixed, onPositionCalculated, id, class and style", async () => {
    let u!: uPlot;
    render(() => (
      <SolidUplot
        id="sales"
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        scales={SCALES}
        onCreate={(c) => (u = c)}
      >
        <TooltipOverlay
          fixed
          id="custom-tooltip"
          class="my-tip"
          zIndex={5}
          style={{ background: "rgb(255, 255, 255)" }}
          onPositionCalculated={(position, placement) => ({
            left: placement === "bottom-right" ? 123 : -1,
            top: position.top + 1000,
          })}
          placement="bottom-right"
        >
          {() => <span />}
        </TooltipOverlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(u).toBeDefined());

    await hover(u, 1);
    const root = byId("custom-tooltip")!;
    expect(root).toHaveClass("my-tip");
    expect(root.style.position).toBe("fixed");
    expect(root.style.zIndex).toBe("5");
    expect(root.style.background).toBe("rgb(255, 255, 255)");
    expect(root.style.left).toBe("123px"); // the placement reached the callback
    expect(parseFloat(root.style.top)).toBeGreaterThanOrEqual(1000);
  });

  test("it is placed exactly like the tooltip() plugin's", async () => {
    const charts: { plugin?: uPlot; component?: uPlot } = {};
    const options = { placement: "bottom-left" as const };
    render(() => (
      <>
        <SolidUplot
          id="plugin"
          width={400}
          height={200}
          data={DATA}
          series={SERIES}
          scales={SCALES}
          plugins={[tooltip(() => <span style={{ display: "block" }} />, options)]}
          onCreate={(c) => (charts.plugin = c)}
        />
        <SolidUplot
          id="component"
          width={400}
          height={200}
          data={DATA}
          series={SERIES}
          scales={SCALES}
          onCreate={(c) => (charts.component = c)}
        >
          <TooltipOverlay {...options}>
            {() => <span style={{ display: "block" }} />}
          </TooltipOverlay>
        </SolidUplot>
      </>
    ));
    await waitFor(() => expect(Object.keys(charts)).toHaveLength(2));

    await hover(charts.plugin!, 1);
    await hover(charts.component!, 1);
    const plugin = byId("plugin-tooltip")!;
    const component = byId("component-tooltip")!;
    expect(component.style.cssText).toBe(plugin.style.cssText);
    expect(component.getAttribute("role")).toBe(plugin.getAttribute("role"));
  });
});

describe("DEPRECATED NAME: Tooltip", () => {
  // 1.1.0 shipped the component as `Tooltip`; it stays importable under that name until 2.0.
  test("the package still exports it, as the same component as TooltipOverlay", () => {
    expect(index.Tooltip).toBe(TooltipOverlay);
  });
});
