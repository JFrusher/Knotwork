import { expect, test } from "vitest";
import { nextNumber, totals, billSchema, chaseMailto, paymentSchema } from "./bills";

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

test("a chase goes to the address in the record, with the sum and the pay link", () => {
  const bill = billSchema.parse({ kind: "invoice", number: "2026-002", date: "2026-05-01", due: "2026-05-15", to: "", lines: [{ text: "Planning", amount: 500 }], vat: 0, notes: "", paid: false, payLink: "https://pay.example/me" });
  const link = decodeURIComponent(chaseMailto(bill, "Gus 07700 900123, gus@example.com"));
  expect(link).toContain("mailto:gus@example.com?subject=Invoice 2026-002 is due");
  expect(link).toContain("£500.00 was due on");
  expect(link).toContain("https://pay.example/me");
  expect(chaseMailto(bill, "no address")).toMatch(/^mailto:\?subject=/);
});

test("only an https address can be a pay link", () => {
  expect(paymentSchema.safeParse({ details: "", link: "javascript:alert(1)" }).success).toBe(false);
  expect(paymentSchema.safeParse({ details: "", link: "http://pay.example" }).success).toBe(false);
  expect(paymentSchema.safeParse({ details: "", link: "" }).success).toBe(true);
});
