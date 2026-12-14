import { fileURLToPath } from "node:url";

import solidPlugin from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

const librarySrc = (path: string) =>
  fileURLToPath(new URL(`../../packages/solid-uplot/src/${path}`, import.meta.url));

// Cross-origin isolation raises performance.now() resolution from 100µs to 5µs in Chromium.
const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export const BENCH_PORT = 4200;

export default defineConfig({
  plugins: [solidPlugin()],
  resolve: {
    // Measure the working tree, so a before/after run needs no library build.
    alias: [
      { find: /^@dschz\/solid-uplot\/plugins$/, replacement: librarySrc("plugins/index.ts") },
      { find: /^@dschz\/solid-uplot$/, replacement: librarySrc("index.ts") },
    ],
    dedupe: ["solid-js", "@solidjs/web", "uplot"],
  },
  build: { target: "esnext" },
  server: { port: BENCH_PORT, strictPort: true, headers: isolationHeaders },
  preview: { port: BENCH_PORT, strictPort: true, headers: isolationHeaders },
});
