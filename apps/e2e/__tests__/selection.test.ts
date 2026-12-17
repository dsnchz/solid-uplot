import { expect, type Page, test } from "@playwright/test";

/** Drags across the chart with the real mouse, from x value `from` to `to`. */
const dragAcross = async (page: Page, from: number, to: number) => {
  const box = (await page.locator("#selection-chart .u-over").boundingBox())!;
  const [x0, x1] = await page.evaluate(
    ([a, b]) => [
      window.__selectionChart!.valToPos(a!, "x"),
      window.__selectionChart!.valToPos(b!, "x"),
    ],
    [from, to],
  );
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + x0!, y);
  await page.mouse.down();
  await page.mouse.move(box.x + x1!, y, { steps: 8 });
  await page.mouse.up();
};

// The README's Selection example: a summary inside <Show when={selection()}> whose button zooms to
// the selection and clears it. The zoom moves the rectangle and the clear removes it in one go.
test.describe("selection summary from the README", () => {
  test("Zoom in zooms to the selection and removes the summary, without errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/test-selection");
    await page.waitForSelector("#selection-chart .u-over");

    await dragAcross(page, 20, 60);
    await expect(page.getByTestId("selection-summary")).toContainText("41 points");

    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.getByTestId("selection-summary")).toHaveCount(0);
    const scale = await page.evaluate(() => window.__selectionChart!.scales["x"]);
    expect(Math.round(scale!.min!)).toBe(20);
    expect(Math.round(scale!.max!)).toBe(60);
    expect(errors).toEqual([]);

    // The reactive graph still runs: a new selection shows a new summary.
    await dragAcross(page, 30, 40);
    await expect(page.getByTestId("selection-summary")).toContainText(/^\d+ points/);
    expect(errors).toEqual([]);
  });
});
