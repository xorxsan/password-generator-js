import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Vitest with a simulated DOM to test the components.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    restoreMocks: true,
  },
});
