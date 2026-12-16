import { expect, type Page, test } from "@playwright/test";

/**
 * Scrolls a chart section to the top of the viewport, hovers its plot at (x, y), and returns
 * where its tooltip landed relative to the plot. Both charts are scrolled the same way, so the
 * viewport edges (which decide flipping) are in the same place for each.
 */
const tooltipOffset = async (
  page: Page,
  sectionTestId: string,
  tooltipId: string,
  point: { x: number; y: number },
) => {
  const overlay = page.getByTestId(sectionTestId).locator(".u-over");
  await overlay.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.mouse.move(0, 0); // start outside every chart
  const box = (await overlay.boundingBox())!;
  await page.mouse.move(box.x + point.x, box.y + point.y);

  const tooltip = page.locator(`#${tooltipId}`);
  await tooltip.waitFor({ state: "visible" });
  const tip = (await tooltip.boundingBox())!;
  return { left: tip.x - box.x, top: tip.y - box.y, width: tip.width, height: tip.height };
};

test.describe("<TooltipOverlay> places its tooltip exactly like the tooltip() plugin", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/test-tooltip");
    await page.waitForSelector(".u-wrap");
  });

  for (const [name, point] of [
    ["in the middle of the plot", { x: 200, y: 150 }],
    // 20px below the viewport top: "top-right" has no room above, so both must flip below.
    ["near the viewport top (flips below the cursor)", { x: 200, y: 20 }],
  ] as const) {
    test(name, async ({ page }) => {
      const plugin = await tooltipOffset(
        page,
        "absolute-chart-section",
        "test-tooltip-absolute",
        point,
      );
      const component = await tooltipOffset(
        page,
        "component-chart-section",
        "test-tooltip-component",
        point,
      );

      expect(component.width).toBeCloseTo(plugin.width, 0);
      expect(component.height).toBeCloseTo(plugin.height, 0);
      expect(component.left).toBeCloseTo(plugin.left, 0);
      expect(component.top).toBeCloseTo(plugin.top, 0);
    });
  }

  test("the near-top case really flips (the tooltip sits below the cursor)", async ({ page }) => {
    const point = { x: 200, y: 20 };
    const component = await tooltipOffset(
      page,
      "component-chart-section",
      "test-tooltip-component",
      point,
    );
    expect(component.top).toBeGreaterThan(point.y);
  });
});

// The first placement used to run before the tooltip was measured (size 0), so a pointer held
// still after entering left the tooltip on top of the cursor until the next move.
test.describe("first appearance, pointer held still", () => {
  for (const [section, id] of [
    ["absolute-chart-section", "test-tooltip-absolute"],
    ["component-chart-section", "test-tooltip-component"],
  ] as const) {
    test(`${id} sits above the cursor ("top-right")`, async ({ page }) => {
      await page.goto("/test-tooltip");
      await page.waitForSelector(".u-wrap");
      const overlay = page.getByTestId(section).locator(".u-over");
      await overlay.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.mouse.move(0, 0);
      const box = (await overlay.boundingBox())!;
      const cursorY = 150;
      await page.mouse.move(box.x + 200, box.y + cursorY); // one move, then nothing

      const tooltip = page.locator(`#${id}`);
      await tooltip.waitFor({ state: "visible" });
      await expect
        .poll(async () => {
          const tip = (await tooltip.boundingBox())!;
          return Math.round(tip.y - box.y + tip.height); // tooltip bottom, plot-relative
        })
        .toBe(cursorY - 8); // TOOLTIP_OFFSET_Y above the cursor
    });
  }
});
