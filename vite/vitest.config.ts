import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Configuració de Vitest amb DOM simulat per provar els components.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    restoreMocks: true,
  },
});
