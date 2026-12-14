import { cleanup, render, waitFor } from "@solidjs/testing-library";
import type { JSX } from "@solidjs/web";
import { createSignal } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { HLine, VLine } from "../lines.tsx";
import { SolidUplot } from "../SolidUplot.tsx";

// x spans exactly 0..10 and y exactly 0..100 (pass-through ranges, so zooms apply as given).
// Expected positions are fractions of the plot size, which uPlot sets on `.u-over`.
const passThrough: uPlot.Range.Function = (_u, min, max) => [min, max];
const DATA: uPlot.AlignedData = [
  [0, 2, 4, 6, 8, 10],
  [0, 100, 40, 60, 20, 80],
];
const SCALES: uPlot.Scales = {
  x: { time: false, range: passThrough },
  y: { range: passThrough },
};
const SERIES: uPlot.Series[] = [{}, { label: "A", stroke: "red" }];

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const px = (value: string) => parseFloat(value);

const renderChart = async (children: () => JSX.Element, scales = SCALES) => {
  let u!: uPlot;
  render(() => (
    <SolidUplot
      width={600}
      height={300}
      data={DATA}
      series={SERIES}
      scales={scales}
      onCreate={(c) => (u = c)}
    >
      {children()}
    </SolidUplot>
  ));
  await waitFor(() => expect(u).toBeDefined());
  await settle();
  return {
    u,
    width: px(u.over.style.width),
    height: px(u.over.style.height),
  };
};

describe("COMPONENT: <HLine /> and <VLine />", () => {
  afterEach(() => {
    cleanup();
  });

  test("HLine sits at its y value, follows y zoom, and follows its prop", async () => {
    const [y, setY] = createSignal(50);
    const { u, height } = await renderChart(() => <HLine y={y()} />);
    const line = () => el("[data-hline]");

    expect(px(line().style.top)).toBeCloseTo(height / 2, 5);

    setY(25);
    await settle();
    expect(px(line().style.top)).toBeCloseTo((height * 3) / 4, 5);

    u.setScale("y", { min: 0, max: 50 }); // y = 25 is now the middle
    await settle();
    expect(px(line().style.top)).toBeCloseTo(height / 2, 5);
  });

  test("VLine sits at its x value and follows x zoom", async () => {
    const { u, width } = await renderChart(() => <VLine x={5} />);
    const line = () => el("[data-vline]");

    expect(px(line().style.left)).toBeCloseTo(width / 2, 5);

    u.setScale("x", { min: 5, max: 15 }); // x = 5 is now the left edge
    await settle();
    expect(px(line().style.left)).toBeCloseTo(0, 5);
  });

  test("HLine reads the y scale it is given", async () => {
    const { height } = await renderChart(() => <HLine y={0.5} scale="share" />, {
      ...SCALES,
      share: { auto: false, range: [0, 1] },
    });

    expect(px(el("[data-hline]").style.top)).toBeCloseTo(height / 2, 5);
  });

  test("draws a centred line from stroke, width and dashed, defaulting to 1px solid currentColor", async () => {
    const [stroke, setStroke] = createSignal("rgb(255, 0, 0)");
    await renderChart(() => (
      <>
        <HLine y={50} stroke={stroke()} width={4} dashed />
        <VLine x={5} />
      </>
    ));

    const h = el("[data-hline]");
    expect(h.style.borderTop).toBe("4px dashed rgb(255, 0, 0)");
    expect(h.style.marginTop).toBe("-2px");

    setStroke("rgb(0, 0, 255)");
    await settle();
    expect(h.style.borderTop).toBe("4px dashed rgb(0, 0, 255)");

    const v = el("[data-vline]");
    // currentColor is a border's initial color, so the shorthand serializes without it.
    expect(v.style.borderLeft).toBe("1px solid");
    expect(v.style.marginLeft).toBe("-0.5px");
  });

  test("renders children on the line, in the layer it is given", async () => {
    await renderChart(() => (
      <>
        <HLine y={50}>
          <span data-testid="label">SLO</span>
        </HLine>
        <VLine x={5} layer="under" />
      </>
    ));

    expect(el("[data-hline]")).toContainElement(el('[data-testid="label"]'));
    expect(el("[data-hline]").closest(".u-over")).not.toBeNull();
    expect(el("[data-vline]").closest(".u-under")).not.toBeNull();
  });
});
