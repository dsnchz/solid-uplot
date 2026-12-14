/// <reference types="bun" />
import { mkdirSync, writeFileSync } from "node:fs";

import { renderToString } from "@solidjs/web";
import { afterEach, beforeEach, describe, expect, type MockInstance, test, vi } from "vitest";

import { SolidUplot } from "../../SolidUplot.tsx";
import { artifactPath, artifactsDir } from "./artifacts.ts";
import { scenarios } from "./scenarios.tsx";

/** The inline style of the chart container. */
const chartStyle = (html: string) => html.match(/class="solid-uplot-chart" style="([^"]*)"/)?.[1];

/**
 * Server half of the hydration lane (vite.config.hydration-server.ts): renders every scenario
 * and writes the markup hydrate.hydration.test.tsx hydrates with the client build of the same
 * source. `bun run test:hydration` runs this half first.
 */
describe("hydration lane: server render", () => {
  mkdirSync(artifactsDir, { recursive: true });

  // The dev server build warns on impure renders (a signal written on the server).
  let warn: MockInstance<typeof console.warn>;
  let error: MockInstance<typeof console.error>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    error = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    expect(warn.mock.calls.map((args) => String(args[0]).split("\n")[0])).toEqual([]);
    expect(error.mock.calls.map((args) => String(args[0]).split("\n")[0])).toEqual([]);
    warn.mockRestore();
    error.mockRestore();
  });

  for (const make of scenarios) {
    const scenario = make();
    test(scenario.name, () => {
      const html = renderToString(() => <scenario.App />);
      expect(html).toContain("_hk=");
      expect(html).toMatch(/<div[^>]* id="[^"]+-root"[^>]* class="solid-uplot"/);
      expect(html).toContain(scenario.childText);
      for (const clientOnly of scenario.clientOnlyText ?? [])
        expect(html).not.toContain(clientOnly);
      // The chart is client-only; its container reserves the chart's size meanwhile.
      expect(chartStyle(html)).toMatch(/min-width:\d+px;min-height:\d+px/);
      expect(html).not.toContain("uplot u-");
      expect(scenario.charts).toEqual([]);
      writeFileSync(artifactPath(scenario.name), html);
    });
  }

  test("with autoResize, the chart container fills its parent instead of reserving a size", () => {
    const html = renderToString(() => (
      <SolidUplot autoResize data={[[1], [2]]} series={[{}, {}]} />
    ));
    expect(chartStyle(html)).toMatch(/flex:1 1 0/);
    expect(chartStyle(html)).not.toMatch(/min-width:[1-9]/);
  });
});
