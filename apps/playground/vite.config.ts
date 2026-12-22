import solidPlugin from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  // the production build is served from GitHub Pages under /solid-uplot/
  base: command === "build" ? "/solid-uplot/" : "/",
  plugins: [tailwindcss(), solidPlugin()],
  server: {
    port: 3000,
  },
  build: {
    target: "esnext",
  },
  resolve: {
    // Solid's development build, with its diagnostics, for development only.
    conditions: command === "build" ? ["browser"] : ["development", "browser"],
  },
}));
