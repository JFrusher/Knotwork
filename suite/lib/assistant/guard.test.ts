import { expect, it } from "vitest";
import { contactDetails } from "./guard";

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
