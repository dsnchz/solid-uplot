import { expect, type Locator, test } from "@playwright/test";

const LEGEND_OFFSET = 8; // pxOffset passed to the legend on the test page

const box = async (locator: Locator) => {
  const b = await locator.boundingBox();
  expect(b).not.toBeNull();
  return b!;
};

/** uPlot positions its horizontal crosshair line with translate(0px, <top>px). */
const crosshairTop = async (section: Locator) => {
  const transform = await section
    .locator(".u-cursor-y")
    .evaluate((el) => (el as HTMLElement).style.transform);
  const match = /translate\(0px,\s*(-?[\d.]+)px\)/.exec(transform);
  expect(match, `unexpected crosshair transform "${transform}"`).not.toBeNull();
  return Number(match![1]);
};

test.describe("Layout after chart creation", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/test-layout");
    await page.waitForSelector("#test-legend");
  });

  test("the legend's size limit follows the plot area when the chart resizes", async ({ page }) => {
    const section = page.getByTestId("legend-section");
    const over = section.locator(".u-over");
    const legendRoot = page.locator("#test-legend");

    const expectLegendFitsPlot = async () => {
      const overBox = await box(over);
      const legendBox = await box(legendRoot);
      expect(legendBox.width).toBeCloseTo(overBox.width - LEGEND_OFFSET * 2, 0);
      expect(legendBox.height).toBeCloseTo(overBox.height - LEGEND_OFFSET * 2, 0);
    };

    await expectLegendFitsPlot();
    const narrowWidth = (await box(over)).width;

    await page.getByTestId("toggle-width").click(); // 400 -> 800
    await expect.poll(async () => (await box(over)).width).toBeGreaterThan(narrowWidth);
    await expectLegendFitsPlot();

    await page.getByTestId("toggle-width").click(); // 800 -> 400
    await expect.poll(async () => (await box(over)).width).toBe(narrowWidth);
    await expectLegendFitsPlot();
  });

  test("the crosshair stays under the pointer when content above the chart grows mid-hover", async ({
    page,
  }) => {
    const section = page.getByTestId("shift-section");
    const over = section.locator(".u-over");
    const banner = page.getByTestId("hover-banner");

    // Enter on the left half (index < 5): no banner yet, and uPlot measures the plot on entry.
    const before = await box(over);
    await page.mouse.move(before.x + 50, before.y + 150);
    await expect(banner).toHaveCSS("height", "0px");

    // Cross index 5 without leaving the plot: the banner pushes the chart down 80px.
    await page.mouse.move(before.x + before.width * 0.75, before.y + 150);
    await expect(banner).toHaveCSS("height", "80px");
    const after = await box(over);
    expect(after.y - before.y).toBeCloseTo(80, 0);

    // Move again, still inside the moved plot. The crosshair must sit under the pointer.
    const pointerY = after.y + 100;
    await page.mouse.move(after.x + after.width * 0.8, pointerY);
    await expect.poll(() => crosshairTop(section)).toBeCloseTo(pointerY - after.y, 0);
  });
});
