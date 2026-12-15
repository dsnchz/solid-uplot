import { expect, type Page, test } from "@playwright/test";

type Probe = {
  /** The marker's left edge in the viewport. */
  readonly markerLeft: number;
  /** Canvas pixel (r, g, b) under the marker's centre. */
  readonly pixel: [number, number, number];
};

type Change = "none" | "zoom" | "resize";

/**
 * Applies `change` and, in the next animation frame (before the browser paints that frame),
 * reads where the marker is and what the canvas shows under it. If the overlay lagged the canvas
 * by a frame, the marker would still sit at the old position over a blank or line pixel.
 */
const probeNextFrame = (page: Page, change: Change) =>
  page.evaluate(async (change) => {
    const u = window.__overlayChart!;
    if (change === "zoom") u.setScale("x", { min: 3, max: 8 });
    if (change === "resize") u.setSize({ width: 900, height: 360 });
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const marker = document.querySelector<HTMLElement>('[data-testid="marker"]')!;
    const m = marker.getBoundingClientRect();
    const canvas = u.root.querySelector("canvas")!;
    const c = canvas.getBoundingClientRect();
    const scale = canvas.width / c.width;
    const x = Math.round((m.left + m.width / 2 - c.left) * scale);
    const y = Math.round((m.top + m.height / 2 - c.top) * scale);
    const [r, g, b] = canvas.getContext("2d")!.getImageData(x, y, 1, 1).data;
    return { markerLeft: m.left, pixel: [r, g, b] } as Probe;
  }, change);

const isRed = ([r, g, b]: [number, number, number]) => r > 200 && g < 80 && b < 80;

test.describe("<Overlay>", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/test-overlay");
    await page.waitForSelector('[data-testid="marker"]');
  });

  test("a marker pinned to a data point sits on the drawn point", async ({ page }) => {
    const probe = await probeNextFrame(page, "none");
    expect(isRed(probe.pixel), `pixel ${probe.pixel}`).toBe(true);
  });

  test("stays on the point in the same frame as a zoom", async ({ page }) => {
    const before = await probeNextFrame(page, "none");
    const after = await probeNextFrame(page, "zoom");

    expect(after.markerLeft).not.toBeCloseTo(before.markerLeft, 0); // it moved...
    expect(isRed(after.pixel), `pixel ${after.pixel}`).toBe(true); // ...onto the redrawn point
  });

  test("stays on the point in the same frame as a resize", async ({ page }) => {
    const before = await probeNextFrame(page, "none");
    const after = await probeNextFrame(page, "resize");

    expect(after.markerLeft).not.toBeCloseTo(before.markerLeft, 0);
    expect(isRed(after.pixel), `pixel ${after.pixel}`).toBe(true);
  });

  test("stays on the point after the width prop changes", async ({ page }) => {
    await page.getByTestId("widen").click();
    await expect.poll(async () => isRed((await probeNextFrame(page, "none")).pixel)).toBe(true);
  });
});

// uPlot starts a drag-to-zoom only from presses on the plotting area itself (its default cursor
// bind handles a mousedown only when the target is the plotting layer), so clickable overlay
// content needs nothing but `pointer-events: auto`. Pinned here: the docs rely on it.
test.describe("clickable overlay content", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/test-overlay");
    await page.waitForSelector('[data-testid="overlay-button"]');
  });

  const xRange = (page: Page) =>
    page.evaluate(() => {
      const x = window.__overlayChart!.scales["x"]!;
      return [x.min, x.max];
    });

  const dragFrom = async (page: Page, x: number, y: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 150, y, { steps: 10 });
    await page.mouse.up();
  };

  test("a press-and-drag that starts on it doesn't zoom; one from the plot does", async ({
    page,
  }) => {
    const full = await xRange(page);
    const button = (await page.getByTestId("overlay-button").boundingBox())!;
    await dragFrom(page, button.x + button.width / 2, button.y + button.height / 2);
    expect(await xRange(page)).toEqual(full);

    const over = (await page.locator("#overlay-chart .u-over").boundingBox())!;
    await dragFrom(page, over.x + 200, over.y + 200);
    expect(await xRange(page)).not.toEqual(full);
  });

  test("it is clickable", async ({ page }) => {
    await page.getByTestId("overlay-button").click();
    await page.getByTestId("overlay-button").click();
    await expect(page.getByTestId("overlay-button")).toHaveText("clicked 2");
  });
});
