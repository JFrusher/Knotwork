import { expect, test } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { readQuotes } from "@/lib/model/slices";
import type { Quote } from "@/lib/model/types";
import { quoteSum } from "./quotes";
import { changeQuotes } from "./edit";

const quote = (over: Partial<Quote> = {}): Quote => ({
  id: "q1",
  supplier: "Hollow Oak Kitchen",
  what: "Catering",
  lines: [
    { id: "a", text: "Wedding breakfast", qty: 96, each: 58, service: true },
    { id: "b", text: "Pizza van", qty: 130, each: 11.5, service: true },
    { id: "c", text: "Staff", qty: 72, each: 16, service: false },
  ],
  servicePercent: 10,
  vat: "added",
  vatPercent: 20,
  deposit: 25,
  depositIsPercent: true,
  goodUntil: "",
  balanceDueOn: "",
  ...over,
});

test("service and VAT that sit outside the listed prices are added to the penny", () => {
  expect(quoteSum(quote())).toEqual({ listed: 8215, service: 706.3, vat: 1784.26, total: 10705.56, deposit: 2676.39, balance: 8029.17 });
});

test("included VAT adds nothing, and a fixed deposit comes off the total", () => {
  const sum = quoteSum(quote({ vat: "included", servicePercent: null, deposit: 150, depositIsPercent: false }));
  expect(sum).toMatchObject({ service: 0, vat: 0, total: 8215, deposit: 150, balance: 8065 });
});

test("with no deposit said, none is invented", () => {
  expect(quoteSum(quote({ deposit: null }))).toMatchObject({ deposit: null, balance: null });
});

test("quotes are read back with what the model has no opinion about, and broken ones are left out", () => {
  const quotes = readQuotes(migrate({ quotes: { items: [{ id: "q1", supplier: "A", colour: "teal", lines: [{ id: "a", qty: 2, each: 3 }, "junk"] }, "junk"] } }));
  expect(quotes).toEqual([
    { id: "q1", colour: "teal", supplier: "A", what: "", lines: [{ id: "a", text: "", qty: 2, each: 3, service: false }], servicePercent: null, vat: "", vatPercent: null, deposit: null, depositIsPercent: false, goodUntil: "", balanceDueOn: "" },
  ]);
});

test("a deposit bigger than the total leaves no balance to show", () => {
  expect(quoteSum(quote({ deposit: 250 })).balance).toBeNull();
});

test("writing quotes copies the rest of their slice", () => {
  expect(changeQuotes({ later: 1 }, [quote()])).toMatchObject({ later: 1, items: [{ id: "q1" }] });
});
