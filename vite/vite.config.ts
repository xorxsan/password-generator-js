import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// La base relativa fa que la build funcioni sota qualsevol subdirectori, també a GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    outDir: "dist",
    target: "es2020",
  },
});
