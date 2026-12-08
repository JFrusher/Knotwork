import { describe, expect, it } from "vitest";
import { CALCULATOR_TOOLS, callCalculator } from "./calculators";

const call = (name: string, args: unknown) => {
  const result = callCalculator(name, args);
  return result.isError ? result : { ...result, value: JSON.parse(result.text) };
};

describe("the public calculators", () => {
  it("answers with the page's own sums and a link to it", () => {
    expect(call("wedding_tables", { guests: 100, seats: 8, top: 0 })).toMatchObject({ value: { tables: 13, spare: 4, page: expect.stringMatching(/\/calculators\/tables$/) } });
    expect(call("wedding_budget", { total: 20000 })).toMatchObject({ value: { lines: expect.arrayContaining([{ what: "Venue and catering", percent: 45, amount: 9000 }]) } });
    expect(call("wedding_day_timeline", { ceremony: "14:00", travel: false })).toMatchObject({ value: { moments: expect.arrayContaining([{ time: "14:00", what: "Ceremony" }]) } });
    expect(call("wedding_drinks", { guests: 80 })).toMatchObject({ value: { buy: expect.arrayContaining([expect.objectContaining({ what: "Fizz", units: "bottles" })]) } });
    const family = { parents: true, siblings: false, grandparents: false };
    expect(call("wedding_family_photos", { one: { name: "Sam", ...family }, other: { name: "Alex", ...family }, party: false })).toMatchObject({ value: { shots: expect.arrayContaining(["The couple with both sets of parents"]) } });
  });

  it("refuses what is not a calculator or not a sensible input", () => {
    expect(CALCULATOR_TOOLS.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(callCalculator("read_wedding", {}).isError).toBe(true);
    expect(callCalculator("wedding_tables", { guests: 0, seats: 8 }).isError).toBe(true);
    expect(callCalculator("wedding_day_timeline", { ceremony: "2pm", travel: false }).isError).toBe(true);
  });
});
