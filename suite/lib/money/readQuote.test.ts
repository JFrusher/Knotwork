// @vitest-environment node
import { describe, expect, it } from "vitest";
import { contactDetails } from "@/lib/assistant/guard";
import { matcher, type Matcher } from "@/lib/assistant/mentions";
import { asOne, namedAgain, quoteFrom, toSend, withoutBank, type Read } from "./readQuote";

const people: Matcher = matcher([{ code: "G1", full: "Rose Smith", first: "Rose", last: "Smith" }]);
const sent = (text: string) => toSend(text, people).text;

describe("what is sent", () => {
  it.each([
    "andré@petal.fr",
    "o'brien@petal.com",
    "petalflowers.co.uk",
    "07700 900123",
    "(01234) 567890",
    "+44 (0) 7700 900123",
    "(555) 123 4567",
    "www.petal.example/book",
    "LS1 4AB",
    "Acc No: 12345678",
    "Account number is 12345678",
    "Account number is 1234 5678",
    "Acc No: 1234 5678",
    "SC: 12-34-56",
    "Sort code 12 34 56",
    "GB29 NWBK 6016 1331 9268 19",
    "IE29 AIBK 9311 5212 3456 78",
    "Rose Smith",
  ])("has none of %s", (secret) => {
    const out = sent(`Pay ${secret} then £40`);
    // The labels may stay; what they label may not.
    for (const part of secret.split(/[\s@'()]+/).filter((p) => p.length > 3 && !/^(account|number|sort|code)$/i.test(p))) expect(out).not.toContain(part);
    expect(out).toContain("then £40");
    expect(contactDetails(out)).toBeNull();
  });

  it.each(["Table centres 10 45.00 450.00", "Chairs 100 250 25000", "1 1200.00 1200.00\n2 1500 3000", "12.06.2027 14.00", "Rose 1200 1500 2000"])(
    "keeps every figure in %s, which could pass for a phone number",
    (text) => {
      const out = sent(text);
      expect(out.match(/\d+(\.\d+)?/g)!.join(" ")).toContain(text.match(/\d+(\.\d+)?/g)!.join(" "));
      expect(out).not.toContain("(removed)");
      expect(contactDetails(out)).toBeNull();
    },
  );
});

it("puts back exactly the words each stand-in replaced, and leaves the supplier's own codes alone", () => {
  const out = toSend("Rose bouquet on C5 card for Smith", people);
  expect(out.text).not.toMatch(/Rose|Smith/);
  const [bouquet, card] = out.text.split(" bouquet on C5 card for ");
  const read: Read = {
    supplier: "Fern",
    what: "Flowers",
    lines: [{ text: `${bouquet} bouquet on C5 card for ${card}`, qty: 1, each: 120, service: false }],
    servicePercent: null,
    vat: "added",
    vatPercent: 20,
    deposit: 25,
    depositIsPercent: true,
    goodUntil: "2027-01-31",
    balanceDueOn: "",
    check: ["Minimum spend is £600."],
  };
  const quote = quoteFrom(namedAgain(read, out.names));
  expect(quote.lines[0]!.text).toBe("Rose bouquet on C5 card for Smith");
  expect(quote.id).toBeTruthy();
  expect(quote.lines[0]!.id).toBeTruthy();
  expect(quote).not.toHaveProperty("check");
});

const page = (part: Partial<Read>): Read => ({
  supplier: "",
  what: "",
  lines: [],
  servicePercent: null,
  vat: "",
  vatPercent: null,
  deposit: null,
  depositIsPercent: true,
  goodUntil: "",
  balanceDueOn: "",
  check: [],
  ...part,
});

it("makes several pages one quote: every line, and each fact from the first page that gives it", () => {
  const line = (text: string) => ({ text, qty: 1, each: 1, service: false });
  const one = asOne([page({ supplier: "Fern", lines: [line("a")], check: ["x"] }), page({ supplier: "Other", vat: "added", deposit: 100, depositIsPercent: false, lines: [line("b")], check: ["y"] })]);
  expect(one).toMatchObject({ supplier: "Fern", vat: "added", deposit: 100, depositIsPercent: false, check: ["x", "y"] });
  expect(one.lines.map((l) => l.text)).toEqual(["a", "b"]);
});

it("takes bank details out of what was read from a picture", () => {
  const out = withoutBank(page({ check: ["Pay to 12-34-56, account 12345678", "IBAN GB29 NWBK 6016 1331 9268 19"] }));
  expect(out.check.join()).not.toMatch(/12-34-56|12345678|9268/);
});

it("takes out an account number written in two halves, but no other pair of figures", () => {
  const out = withoutBank(page({ check: ["Account number is 1234 5678", "Acc: 1234 5678", "Deposit 1250 1400"] }));
  expect(out.check).toEqual(["Account number is (removed)", "Acc: (removed)", "Deposit 1250 1400"]);
});

it.each([
  [{ vat: "added" as const }, { vat: "included" as const }, "VAT"],
  [{ vatPercent: 20 }, { vatPercent: 13.5 }, "VAT"],
  [{ servicePercent: 10 }, { servicePercent: 12.5 }, "service charge"],
])("says so when pages disagree: %o and %o", (first, second, about) => {
  expect(asOne([page(first), page(second)]).check.join()).toContain(`disagree about the ${about}`);
});
