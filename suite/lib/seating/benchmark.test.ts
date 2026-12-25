/**
 * How good the seating solver's plans are, and how long they take, on eight
 * made-up weddings that do not tile neatly. `docs/SEATING-SOLVER.md` holds the
 * numbers and what has been tried. Run with `npm test -w suite -- benchmark`.
 */
import { expect, it } from "vitest";
import { unevenWedding } from "./fixtures";
import { score } from "./score";
import { solve } from "./solve";
import { apartMap, packedStart } from "./start";

const WEDDINGS = [1, 2, 3, 4, 5, 6, 7, 8];
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

it("searching beats the packed start, and plans are no worse than last measured", () => {
  const packed: number[] = [];
  const solved: number[] = [];
  const ms: number[] = [];
  for (const wedding of WEDDINGS) {
    const plan = unevenWedding(wedding);
    packed.push(score(plan, packedStart(plan, {}, apartMap(plan)).at).total);
    for (const seed of [1, 2]) {
      const start = performance.now();
      solved.push(solve({ ...plan, frozen: {}, seed }).score);
      ms.push(performance.now() - start);
    }
  }
  process.stdout.write(`packed start ${mean(packed).toFixed(0)}, solver ${mean(solved).toFixed(0)}, ${mean(ms).toFixed(0)} ms a plan\n`);
  expect(mean(solved)).toBeGreaterThan(mean(packed));
  // The solver is seeded, so this moves only when the solver or the score does.
  expect(mean(solved)).toBeGreaterThanOrEqual(3810);
}, 120_000);
