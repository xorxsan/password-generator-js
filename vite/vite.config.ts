import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A relative base makes the build work under any subdirectory, including GitHub Pages.
// The build target is Vite's default (widely available baseline browsers).
export default defineConfig({
  base: "./",
  plugins: [react()],
  // The worker imports the wasm-pack ES module, so it is bundled as an ES module worker.
  worker: {
    format: "es",
  },
  build: {
    outDir: "dist",
  },
});
