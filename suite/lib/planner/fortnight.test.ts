import { expect, test } from "vitest";
import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { newClient } from "./clients";
import { fortnight } from "./fortnight";

const wedding = (weddingId: string, date: string, ids: string[]): WeddingListingWithState => ({
  weddingId,
  role: "planner",
  names: weddingId,
  date,
  savedAt: null,
  state: { left: 0, blocking: 0, next: null, owed: 0, currency: null, pressing: ids.map((id) => ({ id, message: id, href: "/money" })) },
});

test("unconfirmed suppliers come first, past weddings are left out, and the planner's own dates follow", () => {
  const client = newClient(null, "Gus & Hal");
  client.content.balance = { amount: 500, due: "2026-12-01", paid: false };
  client.content.deposit = { amount: 200, due: "2027-03-01", paid: false };
  client.content.todos = [
    { id: "a", text: "Send the brochure", due: "2027-01-05", done: false, doneOn: "", theirs: false },
    { id: "b", text: "Done already", due: "2027-01-01", done: true, doneOn: "", theirs: false },
  ];

  const due = fortnight(
    [
      wedding("soon", "2027-02-01", ["payments-due"]),
      wedding("later", "2027-06-01", ["unconfirmed-teams"]),
      wedding("gone", "2026-06-01", ["unconfirmed-teams"]),
    ],
    [client],
    "2026-12-24",
    "uk",
  );

  expect(due.map((d) => d.text)).toEqual([
    "unconfirmed-teams",
    "payments-due",
    "Your balance of £500, was due 1 December 2026",
    "Send the brochure, due 5 January 2027",
  ]);
});

test("a tidied-away record asks for nothing", () => {
  const client = newClient(null, "Gus & Hal");
  client.content.archived = true;
  client.content.todos = [{ id: crypto.randomUUID(), text: "Old job", due: "2027-03-01", done: false, doneOn: "", theirs: false }];
  expect(fortnight([], [client], "2027-03-01", "uk")).toEqual([]);
});
