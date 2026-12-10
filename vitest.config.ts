import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@design": path.resolve(__dirname, "design"),
    },
  },
  // the sync tests load the whole map several times and take about 5 s on a busy machine or in the
  // cloud routine, just over vitest's 5 s default (they failed the 2026-11-13 Friday sync); the Friday
  // routines publish only when `npm test` passes, so a slow machine gets 30 s and one retry
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30000, hookTimeout: 30000, retry: 1 },
});
