import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Single-file build inlines the app JS/CSS into one index.html so it runs from
// file://. seed.js stays an external classic script (public/) so the data can be
// re-generated without rebuilding the app.
export default defineConfig({
  // relative base so it works at any GitHub Pages sub-path (user.github.io/water-hardware/)
  base: "./",
  plugins: [viteSingleFile({ useRecommendedBuildConfig: true })],
  build: { target: "es2020" },
  // dedicated ports — 5173/4173 are often taken by another Vite app on the machine
  server: { port: 5181, strictPort: true },
  preview: { port: 4181, strictPort: true },
});
