import solidPlugin from "vite-plugin-solid";
import { configDefaults, defineConfig } from "vitest/config";

const TEST_EXCLUDES = [...configDefaults.exclude, "src/index.tsx"];
const COVERAGE_EXCLUDE = [...TEST_EXCLUDES, "**/*.test.{ts,tsx}"];

export default defineConfig({
  plugins: [solidPlugin()],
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
        lines: 90,
        functions: 92,
        statements: 88,
        branches: 64,
      },
    },
  },
});
