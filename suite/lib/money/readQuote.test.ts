// @vitest-environment node
import { describe, expect, it } from "vitest";
import { contactDetails } from "@/lib/assistant/guard";
import { matcher, type Matcher } from "@/lib/assistant/mentions";
import { quoteFrom, toSend, type Read } from "./readQuote";

const people: Matcher = matcher([{ code: "G1", full: "Niamh Okafor", first: "Niamh", last: "Okafor" }]);

describe("what is sent", () => {
  it("has no email, phone, link, postcode, bank number or name the wedding knows", () => {
    const sent = toSend(
      "Dear Niamh,\nsam@petal.example or 07700 900123, www.petal.example/book, LS1 4AB\nSort code: 12-34-56 Account no. 12345678\nIBAN GB29 NWBK 6016 1331 9268 19 then £40",
      people,
    );
    for (const secret of ["Niamh", "petal", "07700", "LS1", "12-34-56", "12345678", "NWBK", "9268"]) expect(sent).not.toContain(secret);
    expect(sent).toContain("then £40");
    expect(contactDetails(sent)).toBeNull();
  });

  it("keeps prices that stand side by side, which would pass for a phone number", () => {
    const sent = toSend("Table centres 10 45.00 450.00\n1 1200.00 1200.00", people);
    expect(sent).toBe("Table centres 10 45.00 | 450.00 |\n1 1200.00 | 1200.00");
    expect(contactDetails(sent)).toBeNull();
  });
});

it("what was read becomes a quote with names put back and ids of its own", () => {
  const read: Read = {
    supplier: "S1",
    what: "Flowers",
    lines: [{ text: "Bouquet for G1", qty: 1, each: 120, service: false }],
    servicePercent: null,
    vat: "added",
    vatPercent: 20,
    deposit: 25,
    depositIsPercent: true,
    goodUntil: "2027-01-31",
    balanceDueOn: "",
    check: ["Minimum spend is £600."],
  };
  const quote = quoteFrom(read, (said) => said.replace("S1", "Fern").replace("G1", "Niamh"));
  expect(quote).toMatchObject({ supplier: "Fern", lines: [{ text: "Bouquet for Niamh", each: 120 }], vatPercent: 20 });
  expect(quote.id).toBeTruthy();
  expect(quote.lines[0]!.id).toBeTruthy();
  expect(quote).not.toHaveProperty("check");
});
