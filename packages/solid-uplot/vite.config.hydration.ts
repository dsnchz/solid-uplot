import solidPlugin from "@solidjs/vite-plugin";
import { defineConfig } from "vitest/config";

/**
 * Hydration lane, client half: the jsdom suite's setup with `hydratable: true` and the dev
 * runtime, whose hydration checks warn on a mismatch and throw when hydration would have to
 * create DOM. Hydrates the markup the server half (vite.config.hydration-server.ts) wrote.
 * The refresh (HMR) transform stays off: it adds owners and breaks hydration-key parity.
 */
export default defineConfig({
  plugins: [solidPlugin({ refresh: false, solid: { hydratable: true } })],
  resolve: {
    conditions: ["development", "browser"],
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./setupTests.ts"],
    include: ["src/**/*.hydration.test.{ts,tsx}"],
  },
});
