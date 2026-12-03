import solidPlugin from "@solidjs/vite-plugin";
import { configDefaults, defineConfig } from "vitest/config";

// The hydration lane has its own configs (vite.config.hydration*.ts).
const TEST_EXCLUDES = [
  ...configDefaults.exclude,
  "src/index.tsx",
  "src/**/*.hydration*.test.{ts,tsx}",
];
const COVERAGE_EXCLUDE = [...TEST_EXCLUDES, "**/*.test.{ts,tsx}", "src/**/__tests__/**"];

export default defineConfig({
  plugins: [solidPlugin()],
  build: {
    target: "esnext",
    lib: {
      entry: {
        index: "src/index.ts",
        plugins: "src/plugins/index.ts",
        utils: "src/utils/index.ts",
      },
      formats: ["es"],
    },
    rollupOptions: {
      external: [/^solid-js/, /^@solidjs\//, /^uplot/],
    },
  },
  resolve: {
    conditions: ["development", "browser"],
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./setupTests.ts"],
    exclude: TEST_EXCLUDES,
    coverage: {
      provider: "istanbul",
      exclude: COVERAGE_EXCLUDE,
      // Floor at the current coverage, so CI (which runs test:cov) fails on regressions.
      // Raise these as coverage improves.
      thresholds: {
        lines: 91,
        functions: 91,
        statements: 90,
        branches: 72,
      },
    },
  },
});
