import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/policy/**", "src/store/**", "src/consent/**"],
      reporter: ["text", "text-summary"],
    },
  },
});
