import { expect, test } from "vitest";
import { nextNumber, totals } from "./bills";

test("a bill's lines add up to the penny, with VAT rounded once", () => {
  const lines = [{ text: "Planning", amount: 0.1 }, { text: "On the day", amount: 0.2 }, { text: "Discount", amount: -0.05 }];
  expect(totals({ lines, vat: 0 })).toEqual({ net: 0.25, tax: 0, total: 0.25 });
  expect(totals({ lines: [{ text: "Fee", amount: 999.99 }], vat: 20 })).toEqual({ net: 999.99, tax: 200, total: 1199.99 });
});

test("a new number follows the highest of the year, whatever was removed or retyped", () => {
  expect(nextNumber([], "2026")).toBe("2026-001");
  expect(nextNumber(["2026-002", "2025-009", "INV7", "2026-x"], "2026")).toBe("2026-003");
  expect(nextNumber(["2026-014"], "2027")).toBe("2027-001");
});
