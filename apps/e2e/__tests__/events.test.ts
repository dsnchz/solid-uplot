import { expect, type Page, test } from "@playwright/test";

/** Moves the pointer onto x value `x` (placed by uPlot's own scale), mid-height. */
const hoverAt = async (page: Page, x: number) => {
  const box = (await page.locator("#events-chart .u-over").boundingBox())!;
  const left = await page.evaluate((x) => window.__eventsChart!.valToPos(x, "x"), x);
  await page.mouse.move(box.x + left, box.y + box.height / 2);
};

const tooltip = (page: Page) => page.locator("#events-chart-tooltip");
const listedEvents = (page: Page) => page.getByTestId("tooltip-event");
const dot = (page: Page, id: string) => page.getByTestId(`dot-${id}`);

// Markers and the tooltip read the same cursor from the bus: when the crosshair is on an event,
// its marker lights up and the tooltip lists it.
test.describe("event markers and the tooltip, from the cursor on the bus", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/test-events");
    await page.waitForSelector('[data-testid="dot-deploy"]');
    await page.mouse.move(0, 0);
  });

  test("on an event, its marker lights up and the tooltip lists it", async ({ page }) => {
    await hoverAt(page, 3);
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "true");
    await expect(dot(page, "alert")).toHaveAttribute("data-active", "false");
    await expect(listedEvents(page)).toHaveText(["Deploy v2.3"]);
  });

  test("follows the crosshair to an event between samples", async ({ page }) => {
    await hoverAt(page, 3);
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "true");

    await hoverAt(page, 6.5);
    await expect(dot(page, "alert")).toHaveAttribute("data-active", "true");
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "false");
    await expect(listedEvents(page)).toHaveText(["Alert fired"]);
  });

  test("away from every event, nothing lights up and the tooltip lists none", async ({ page }) => {
    await hoverAt(page, 5);
    await expect(tooltip(page)).toBeVisible();
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "false");
    await expect(dot(page, "alert")).toHaveAttribute("data-active", "false");
    await expect(listedEvents(page)).toHaveCount(0);
  });

  // The end of a drag-zoom, wheel zoom, or streaming data moving the x range: the scale changes
  // while the pointer stays put, so the cursor's position on the bus does not change.
  test("a zoom under a still crosshair moves the match to the event now under it", async ({
    page,
  }) => {
    await hoverAt(page, 3); // 30% across the plot (x range 0-10)
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "true");

    // x range 5-10 puts x = 6.5 at that same 30% (5 + 0.3 * 5), and x = 3 out of view.
    await page.evaluate(() => window.__eventsChart!.setScale("x", { min: 5, max: 10 }));
    await expect(dot(page, "alert")).toHaveAttribute("data-active", "true");
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "false");
    await expect(listedEvents(page)).toHaveText(["Alert fired"]);
  });

  test("leaving the chart clears the marker and hides the tooltip", async ({ page }) => {
    await hoverAt(page, 3);
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "true");

    await page.mouse.move(0, 0);
    await expect(dot(page, "deploy")).toHaveAttribute("data-active", "false");
    await expect(tooltip(page)).toBeHidden();
  });
});
