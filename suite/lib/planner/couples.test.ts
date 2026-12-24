import { expect, test } from "vitest";
import { nearness, phoneIn, sameDay } from "./couples";

test("a number is found among the words, and a date or a price is not one", () => {
  expect(phoneIn("Gus 07700 900123, gus@example.com")).toBe("07700900123");
  expect(phoneIn("+44 (0)7700-900456")).toBe("+447700900456");
  expect(phoneIn("met 12/06, budget 15000")).toBeNull();
});

test("two weddings on one day are named together, and past days are let be", () => {
  const on = (name: string, date: string) => ({ name, date });
  expect(sameDay([on("A", "2027-06-12"), on("B", "2027-06-12"), on("C", "2027-06-13"), on("D", "2020-01-01"), on("E", "2020-01-01"), on("F", "")], "2026-12-24")).toEqual([
    { date: "2027-06-12", names: ["A", "B"] },
  ]);
});

test("nearness colours by how long is left", () => {
  expect([nearness("2027-01-10", "2026-12-24"), nearness("2027-03-01", "2026-12-24"), nearness("2027-06-01", "2026-12-24"), nearness("2026-01-01", "2026-12-24")]).toEqual(["near", "soon", "far", null]);
});

test.each([
  ["sam199012345@example.com 07700 900123", "07700900123"],
  ["07700 900123 - 2pm onwards", "07700900123"],
  ["07700 900123 (2nd number is mum)", "07700900123"],
  ["+44 (0)7700 900123", "+447700900123"],
  ["01632-960 123", "01632960123"],
  ["(01632) 960123", "01632960123"],
])("the number in %j is %s", (contact, number) => {
  expect(phoneIn(contact)).toBe(number);
});

test.each([
  ["07700 900123 24/7", "07700900123"],
  ["07700 900123 12/06 venue visit", "07700900123"],
  ["Flat 2 07700 900123", "07700900123"],
  ["07700 900123 07700 900456", "07700900123"],
  ["07700 900123/07700 900456", "07700900123"],
  ["gus@x.com,07700 900123", "07700900123"],
  ["07700.900.123", "07700900123"],
  ["(555) 123-4567", "5551234567"],
  ["2027-06-12 14:00", null],
  ["budget 15000 2027", null],
])("%j gives %s", (contact, number) => {
  expect(phoneIn(contact)).toBe(number);
});
