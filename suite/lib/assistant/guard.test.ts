import { expect, it } from "vitest";
import { contactDetails, withoutContacts } from "./guard";

it.each([
  ["mail me at a.b+c@example.co.uk", "an email address"],
  ["see https://example.com", "a link"],
  ["call 07700 900123", "a phone number"],
  ["or +44 (0)20 7946-0958", "a phone number"],
  ["it's at SW1A 1AA", "a postcode"],
])("finds the contact detail in %j", (text, kind) => {
  expect(contactDetails(text)).toBe(kind);
});

it.each(["The wedding is on 2027-06-12 at 14:30.", "Table 12 seats 10 of 120 guests.", "Budget 12,000.50", "G12 and P3", "Wedding on 2026-12-03. 80 guests."])(
  "lets ordinary planning through: %j",
  (text) => {
    expect(contactDetails(text)).toBeNull();
  },
);

it("takes every contact detail out of a pasted quote, and keeps its figures and dates", () => {
  const quote = "Bloom Florals, 12 High St, SW1A 1AA. hello@bloom.example · 020 7946 0958 · https://bloom.example\nTotal £1,850. Deposit £400 by 2027-01-15, balance due 2027-05-01.";
  const clean = withoutContacts(quote);
  expect(contactDetails(clean)).toBeNull();
  expect(clean).toContain("Total £1,850. Deposit £400 by 2027-01-15, balance due 2027-05-01.");
  expect(clean).toContain("Bloom Florals");
});

it("reads a long run of letters in linear time, not the 17 seconds it took to rescan it from every letter", () => {
  const started = performance.now();
  expect(contactDetails("a".repeat(100_000))).toBeNull();
  expect(performance.now() - started).toBeLessThan(500);
});

it("still finds an address with a very long name before the @", () => {
  expect(contactDetails(`${"x".repeat(200)}@example.com`)).toBe("an email address");
});

it("still finds an address whose first domain label is very long", () => {
  expect(contactDetails(`me@${"d".repeat(307)}.com`)).toBe("an email address");
});

it("takes the whole of a link out, with or without its https", () => {
  for (const link of ["https://gifts.example/alex?a=1", "www.gifts.example/alex", "gifts.example/alex"]) {
    expect(contactDetails(`Our list is at ${link}`)).toBe("a link");
    expect(withoutContacts(`Our list is at ${link} for now`)).toBe("Our list is at (removed) for now");
  }
  expect(contactDetails("Vegan and/or halal, e.g. 1/2 a table")).toBeNull();
});
