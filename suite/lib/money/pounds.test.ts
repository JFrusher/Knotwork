import { expect, test } from "vitest";
import { cashIn, symbolOf } from "./pounds";

test("money is written in the couple's own currency, pounds until they choose", () => {
  expect(cashIn({ currency: null })(1500)).toBe("£1,500");
  expect(cashIn({ currency: "USD" })(12.5)).toBe("$12.50");
  expect(symbolOf({ currency: "EUR" })).toBe("€");
});
