import { expect, test } from "vitest";
import { newClient, type Client } from "./clients";
import { invoiceCsv, moneyYear } from "./moneyYear";

const client = (name: string, change: Partial<Client["content"]>): Client => {
  const made = newClient(null, name);
  return { ...made, content: { ...made.content, ...change } };
};

test("a year counts fees by the day they are due, and lists what is late", () => {
  const sum = moneyYear(
    [
      client("Gus and Hal", { date: "2027-06-12", commission: 50, deposit: { amount: 500, due: "2027-01-10", paid: true }, balance: { amount: 700.1, due: "2027-03-01", paid: false } }),
      client("Ada and Bo", { deposit: { amount: 100.2, due: "2027-03-05", paid: false }, balance: { amount: 40, due: "", paid: false } }),
      client("Gone", { stage: "lost", deposit: { amount: 999, due: "2027-01-01", paid: false }, balance: { amount: 0, due: "", paid: false } }),
      client("Last year", { deposit: { amount: 1, due: "2026-01-01", paid: false }, balance: { amount: 0, due: "", paid: false } }),
    ],
    "2027",
    "2027-04-01",
  );
  expect(sum).toMatchObject({ booked: 1300.3, paid: 500, undated: 40, commission: 50 });
  expect(sum.months.slice(0, 3)).toEqual([500, 0, 800.3]);
  expect(sum.overdue.map((o) => [o.name, o.what])).toEqual([["Last year", "deposit"], ["Gus and Hal", "balance"], ["Ada and Bo", "deposit"]]);
});

test("the spreadsheet cannot run what is typed into it", () => {
  const csv = invoiceCsv([{ number: "1", date: "2027-01-01", due: "", to: "=HYPERLINK(1)", net: 1, tax: 0.2, total: 1.2, paid: false }]);
  expect(csv).toContain("'=HYPERLINK(1),1.00,0.20,1.20,No");
});

test("a credit keeps its minus sign as a number the accountant can add up", () => {
  const csv = invoiceCsv([{ number: "1", date: "2026-05-01", due: "2026-05-15", to: "=cmd", net: -50, tax: 0, total: -50, paid: false }]);
  expect(csv).toContain(",'=cmd,-50.00,0.00,-50.00,No");
});

test("a fee left unpaid from an earlier year is still overdue", () => {
  const owed = client("Gus and Hal", { balance: { amount: 100, due: "2026-12-01", paid: false } });
  expect(moneyYear([owed], "2027", "2027-01-01").overdue).toHaveLength(1);
});
