import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Integration suites share a single PostgreSQL database; run test files sequentially.
    fileParallelism: false,
    clearMocks: true,
    restoreMocks: true,
  },
});
