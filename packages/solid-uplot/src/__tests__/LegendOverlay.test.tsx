import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createSignal, For, Show } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { useUplot } from "../chart.tsx";
import * as index from "../index.ts";
import { LegendOverlay } from "../LegendOverlay.tsx";
import { legend } from "../plugins/legend.tsx";
import { SolidUplot } from "../SolidUplot.tsx";

const DATA: uPlot.AlignedData = [
  [0, 1, 2],
  [10, 20, 30],
  [5, 15, 25],
];
const SERIES: uPlot.Series[] = [{}, { label: "Revenue" }, { label: "Cost" }];

const byId = (id: string) => document.getElementById(id) as HTMLElement | null;

describe("COMPONENT: <LegendOverlay />", () => {
  afterEach(() => {
    cleanup();
  });

  test("defaults: top-left of the plotting area, 8px in, the chart's legend id and role", async () => {
    render(() => (
      <SolidUplot id="sales" width={400} height={200} data={DATA} series={SERIES}>
        <LegendOverlay>
          <span data-testid="content">legend</span>
        </LegendOverlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(byId("sales-legend")).not.toBeNull());

    const root = byId("sales-legend")!;
    expect(root.closest(".u-over")).not.toBeNull();
    expect(root).toHaveAttribute("role", "group");
    expect(root).toHaveAttribute("aria-label", "Chart legend");
    expect(root).toContainElement(document.querySelector('[data-testid="content"]'));
    expect(root.style.left).toBe("8px");
    expect(root.style.right).toBe("");
    expect(root.style.top).toBe("8px");
    expect(root.style.maxWidth).toBe("calc(100% - 16px)");
    expect(root.style.maxHeight).toBe("calc(100% - 16px)");
    expect(root.style.zIndex).toBe("10");
    expect(root.style.pointerEvents).toBe("none");
    expect(root.style.overflow).toBe("auto");
  });

  test("placement, offset, id, class and style override the defaults", async () => {
    render(() => (
      <SolidUplot id="sales" width={400} height={200} data={DATA} series={SERIES}>
        <LegendOverlay
          placement="top-right"
          pxOffset={12}
          id="custom-legend"
          class="my-legend"
          style={{ background: "rgb(255, 255, 255)" }}
        >
          <span />
        </LegendOverlay>
      </SolidUplot>
    ));
    await waitFor(() => expect(byId("custom-legend")).not.toBeNull());

    const root = byId("custom-legend")!;
    expect(root).toHaveClass("my-legend");
    expect(root.style.right).toBe("12px");
    expect(root.style.left).toBe("");
    expect(root.style.maxWidth).toBe("calc(100% - 24px)");
    expect(root.style.background).toBe("rgb(255, 255, 255)");
    expect(byId("sales-legend")).toBeNull();
  });

  test("the content reads the chart with useUplot()", async () => {
    const SeriesNames = () => {
      const { u } = useUplot();
      return (
        <For each={u().series.slice(1)}>
          {(series) => <span data-testid="series-name">{String(series.label)}</span>}
        </For>
      );
    };
    render(() => (
      <SolidUplot id="sales" width={400} height={200} data={DATA} series={SERIES}>
        <LegendOverlay>
          <SeriesNames />
        </LegendOverlay>
      </SolidUplot>
    ));

    await waitFor(() =>
      expect(
        [...document.querySelectorAll('[data-testid="series-name"]')].map((el) => el.textContent),
      ).toEqual(["Revenue", "Cost"]),
    );
  });

  test("showing and hiding it leaves the chart alone", async () => {
    const created: uPlot[] = [];
    const [shown, setShown] = createSignal(true);
    render(() => (
      <SolidUplot
        id="sales"
        width={400}
        height={200}
        data={DATA}
        series={SERIES}
        onCreate={(u) => created.push(u)}
      >
        <Show when={shown()}>
          <LegendOverlay>
            <span />
          </LegendOverlay>
        </Show>
      </SolidUplot>
    ));
    await waitFor(() => expect(byId("sales-legend")).not.toBeNull());

    setShown(false);
    await waitFor(() => expect(byId("sales-legend")).toBeNull());
    setShown(true);
    await waitFor(() => expect(byId("sales-legend")).not.toBeNull());

    expect(created).toHaveLength(1);
  });

  test("its container matches the legend() plugin's", async () => {
    render(() => (
      <>
        <SolidUplot
          id="plugin"
          width={400}
          height={200}
          data={DATA}
          series={SERIES}
          plugins={[legend(() => <span />, { placement: "top-right", pxOffset: 6 })]}
        />
        <SolidUplot id="component" width={400} height={200} data={DATA} series={SERIES}>
          <LegendOverlay placement="top-right" pxOffset={6}>
            <span />
          </LegendOverlay>
        </SolidUplot>
      </>
    ));
    await waitFor(() => expect(byId("component-legend")).not.toBeNull());

    const plugin = byId("plugin-legend")!;
    const component = byId("component-legend")!;
    expect(component.style.cssText).toBe(plugin.style.cssText);
    expect(component.getAttribute("role")).toBe(plugin.getAttribute("role"));
    expect(component.getAttribute("aria-label")).toBe(plugin.getAttribute("aria-label"));
  });
});

describe("DEPRECATED NAME: Legend", () => {
  // 1.1.0 shipped the component as `Legend`; it stays importable under that name until 2.0.
  test("the package still exports it, as the same component as LegendOverlay", () => {
    expect(index.Legend).toBe(LegendOverlay);
  });
});
