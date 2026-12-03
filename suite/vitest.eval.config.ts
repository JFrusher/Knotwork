import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

/**
 * Charis's eval: real questions to the real provider, so never part of `npm test`.
 * Run with `npm run eval:charis`. It spends much of a day's free tokens: about 160K a run,
 * measured, split between the two models.
 */
export default defineConfig({
  resolve: { alias: { "@": root } },
  test: {
    include: ["lib/assistant/eval/*.eval.ts"],
    environment: "node",
    testTimeout: 60 * 60_000,
  },
});
