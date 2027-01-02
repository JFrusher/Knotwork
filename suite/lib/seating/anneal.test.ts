import { expect, it, vi } from "vitest";
import * as seating from "@jfrusher/knotwork/seating";

// Every test in solve.test.ts, again, with the annealing engine behind `solve`.
vi.mock("@jfrusher/knotwork/seating", async (original) => {
  const real = await original<typeof seating>();
  return { ...real, solve: real.solveAnnealed };
});
await import("./solve.test");

it("ran those against the annealing engine", () => {
  expect(seating.solve).toBe(seating.solveAnnealed);
});
