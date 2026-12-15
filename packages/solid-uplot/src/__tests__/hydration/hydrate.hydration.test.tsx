/// <reference types="bun" />
import { existsSync, readFileSync } from "node:fs";

import { waitFor } from "@solidjs/testing-library";
import { hydrate } from "@solidjs/web";
import { flush } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";

import { artifactPath } from "./artifacts.ts";
import { scenarios } from "./scenarios.tsx";

/**
 * Client half of the hydration lane (vite.config.hydration.ts): hydrates the markup
 * render.hydration.server.test.tsx wrote, with the hydratable client build of the same source.
 *
 * 1. Hydration neither warns nor errors (the dev runtime warns on a claim mismatch).
 * 2. The server's elements are claimed, not re-created; the only new DOM is the chart, inside
 *    the server's chart container.
 * 3. The chart is created in that container, and the wrapper's server-rendered id matches the
 *    chart's (generated ids agree between server and client).
 * 4. The hydrated chart is live: moving the cursor opens the tooltip.
 */

const loadArtifact = (name: string): string => {
  const file = artifactPath(name);
  if (!existsSync(file)) {
    throw new Error(`Missing server markup for "${name}": run bun run test:hydration.`);
  }
  return readFileSync(file, "utf-8");
};

const allNodes = (root: Node): Node[] => {
  const out: Node[] = [];
  const walk = (n: Node) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      out.push(c);
      walk(c);
    }
  };
  walk(root);
  return out;
};

describe("hydration lane: client hydrate", () => {
  let dispose: (() => void) | undefined;
  let host: HTMLDivElement | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    host?.remove();
  });

  for (const make of scenarios) {
    const scenario = make();
    test(scenario.name, async () => {
      const current = document.createElement("div");
      host = current;
      document.body.appendChild(current);
      // The bootstrap the hydration script installs in a real page.
      Reflect.set(globalThis, "_$HY", { events: [], completed: new WeakSet(), r: {}, fe() {} });
      current.innerHTML = loadArtifact(scenario.name);
      // A browser runs the server's inline scripts (they tell the client which <Loading>
      // boundaries rendered a fallback); scripts inserted with innerHTML never run, so run them.
      for (const script of current.querySelectorAll("script")) {
        new Function(script.textContent ?? "")();
      }

      const serverNodes = new Set(allNodes(current));
      const wrapper = current.querySelector<HTMLElement>(".solid-uplot")!;
      const chartContainer = current.querySelector<HTMLElement>(".solid-uplot-chart")!;
      const serverId = wrapper.id;

      const warn = vi.spyOn(console, "warn");
      const error = vi.spyOn(console, "error");
      try {
        dispose = hydrate(() => <scenario.App />, current);
        flush();
        await waitFor(() => expect(scenario.charts).toHaveLength(1));
        const u = scenario.charts[0]!;

        // (2) claimed: the server's wrapper, container and children are the live elements
        expect(current.querySelector(".solid-uplot")).toBe(wrapper);
        expect(current.querySelector(".solid-uplot-chart")).toBe(chartContainer);
        expect(wrapper.textContent).toContain(scenario.childText);
        const created = allNodes(current).filter(
          (n) =>
            !serverNodes.has(n) &&
            !(n.nodeType === 3 && n.nodeValue === "") &&
            !chartContainer.contains(n) &&
            // Children that read the chart render after hydration, by design.
            !(n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest("[data-client-only]"),
        );
        expect(created.map((n) => n.nodeName)).toEqual([]);

        // (3) the chart mounts in the server's container, under the server's id
        expect(u.root.parentElement).toBe(chartContainer);
        expect(wrapper.id).toBe(serverId);
        expect(serverId).toBe(`${u.root.id}-root`);

        for (const clientOnly of scenario.clientOnlyText ?? []) {
          await waitFor(() => expect(wrapper.textContent).toContain(clientOnly));
        }
        scenario.afterHydrate?.();
        await waitFor(() => expect(u.data[0]?.length).toBeGreaterThan(0));

        // (4) live
        u.setCursor({ left: 10, top: 10 });
        await waitFor(() => expect(u.root.querySelector('[role="tooltip"]')).not.toBeNull());

        // (1)
        expect(warn.mock.calls.map((args) => String(args[0]))).toEqual([]);
        expect(error.mock.calls.map((args) => String(args[0]))).toEqual([]);
      } finally {
        warn.mockRestore();
        error.mockRestore();
      }
    });
  }
});
