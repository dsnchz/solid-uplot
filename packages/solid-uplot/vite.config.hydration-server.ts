import solidPlugin from "@solidjs/vite-plugin";
import path from "path";
import { defineConfig } from "vitest/config";

/**
 * Hydration lane, server half: compiles the components with `generate: "ssr"` and
 * `hydratable: true` and runs them in plain Node (no DOM), so `renderToString` exercises the
 * real server path and the markup carries hydration keys. Renders
 * src/__tests__/hydration/scenarios.tsx and writes the markup the client half
 * (vite.config.hydration.ts) hydrates. Run both with `bun run test:hydration`. The dev server
 * builds run the runtime's server checks.
 */
export default defineConfig({
  plugins: [solidPlugin({ solid: { generate: "ssr", hydratable: true } })],
  resolve: {
    alias: [
      {
        find: /^@solidjs\/web$/,
        replacement: path.resolve(
          import.meta.dirname,
          "node_modules/@solidjs/web/dist/server.dev.js",
        ),
      },
      {
        find: /^solid-js$/,
        replacement: path.resolve(import.meta.dirname, "node_modules/solid-js/dist/server.dev.js"),
      },
    ],
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.hydration.server.test.{ts,tsx}"],
    server: {
      // Inline Solid so the server-build aliases apply to the whole module graph.
      deps: { inline: [/solid-js/, /@solidjs/] },
    },
  },
});
