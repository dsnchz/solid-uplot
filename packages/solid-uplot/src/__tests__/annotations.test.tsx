import { cleanup, render, waitFor } from "@solidjs/testing-library";
import type { JSX } from "@solidjs/web";
import { createSignal } from "solid-js";
import type uPlot from "uplot";
import { afterEach, describe, expect, test } from "vitest";

import { Band, HLine, Marker, VLine } from "../annotations.tsx";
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

describe("COMPONENT: <Band />", () => {
  afterEach(() => {
    cleanup();
  });

  test("an x range spans the full height between its bounds, in either order, and follows zoom", async () => {
    const { u, width } = await renderChart(() => (
      <>
        <Band x1={2.5} x2={7.5} />
        <Band x1={7.5} x2={2.5} class="reversed" />
      </>
    ));

    for (const band of document.querySelectorAll<HTMLElement>("[data-band]")) {
      expect(px(band.style.left)).toBeCloseTo(width / 4, 5);
      expect(px(band.style.width)).toBeCloseTo(width / 2, 5);
      expect(band.style.top).toBe("0px");
      expect(band.style.height).toBe("100%");
    }

    u.setScale("x", { min: 2.5, max: 12.5 }); // the band now covers the left half
    await settle();
    const band = el("[data-band]");
    expect(px(band.style.left)).toBeCloseTo(0, 5);
    expect(px(band.style.width)).toBeCloseTo(width / 2, 5);
  });

  test("a y range spans the full width; both ranges make a rectangle", async () => {
    const { width, height } = await renderChart(() => (
      <>
        <Band y1={75} y2={25} class="rows" />
        <Band x1={0} x2={5} y1={50} y2={100} class="rect" />
      </>
    ));

    const rows = el(".rows");
    expect(rows.style.left).toBe("0px");
    expect(rows.style.width).toBe("100%");
    expect(px(rows.style.top)).toBeCloseTo(height / 4, 5);
    expect(px(rows.style.height)).toBeCloseTo(height / 2, 5);

    const rect = el(".rect"); // the top-left quarter
    expect(px(rect.style.left)).toBeCloseTo(0, 5);
    expect(px(rect.style.width)).toBeCloseTo(width / 2, 5);
    expect(px(rect.style.top)).toBeCloseTo(0, 5);
    expect(px(rect.style.height)).toBeCloseTo(height / 2, 5);
  });

  test("reads the y scale it is given", async () => {
    const { height } = await renderChart(() => <Band y1={0.5} y2={1} scale="share" />, {
      ...SCALES,
      share: { auto: false, range: [0, 1] },
    });

    const band = el("[data-band]"); // the top half
    expect(px(band.style.top)).toBeCloseTo(0, 5);
    expect(px(band.style.height)).toBeCloseTo(height / 2, 5);
  });

  test("draws behind the series by default with a translucent fill", async () => {
    await renderChart(() => (
      <>
        <Band x1={2} x2={4} class="default">
          <span data-testid="band-label">incident</span>
        </Band>
        <Band x1={2} x2={4} layer="over" fill="rgb(255, 0, 0)" class="custom" />
      </>
    ));

    expect(el(".default").closest(".u-under")).not.toBeNull();
    expect(el(".default").style.background).toBe("rgba(128, 128, 128, 0.15)");
    expect(el(".default")).toContainElement(el('[data-testid="band-label"]'));
    expect(el(".custom").closest(".u-over")).not.toBeNull();
    expect(el(".custom").style.background).toBe("rgb(255, 0, 0)");
  });
});

describe("COMPONENT: <Marker />", () => {
  afterEach(() => {
    cleanup();
  });

  test("centres its content on a data point and follows zoom", async () => {
    const { u, width, height } = await renderChart(() => (
      <Marker x={5} y={50}>
        <span data-testid="dot">•</span>
      </Marker>
    ));
    const marker = () => el("[data-marker]");

    expect(px(marker().style.left)).toBeCloseTo(width / 2, 5);
    expect(px(marker().style.top)).toBeCloseTo(height / 2, 5);
    expect(marker().style.transform).toBe("translate(-50%, -50%)");
    expect(marker()).toContainElement(el('[data-testid="dot"]'));
    expect(marker().closest(".u-over")).not.toBeNull();

    u.setScale("x", { min: 5, max: 15 }); // x = 5 is now the left edge
    u.setScale("y", { min: 50, max: 150 }); // y = 50 is now the bottom edge
    await settle();
    expect(px(marker().style.left)).toBeCloseTo(0, 5);
    expect(px(marker().style.top)).toBeCloseTo(height, 5);
  });

  test("reads the y scale it is given", async () => {
    const { height } = await renderChart(
      () => (
        <Marker x={5} y={0.25} scale="share">
          <span />
        </Marker>
      ),
      { ...SCALES, share: { auto: false, range: [0, 1] } },
    );

    expect(px(el("[data-marker]").style.top)).toBeCloseTo((height * 3) / 4, 5);
  });
});
