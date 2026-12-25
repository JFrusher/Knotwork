import { expect, test } from "vitest";
import { DEFAULT_ALLOW } from "@/lib/assistant/allow";
import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { askAbout } from "./ask";
import { newClient } from "./clients";
import type { Due } from "./fortnight";

test("names and contact details stay in the browser, and come back into the answer", () => {
  const wedding = { weddingId: "w-1", names: "Ivy and Jo", date: "2027-06-12", role: "planner" } as WeddingListingWithState;
  const enquiry = { ...newClient(null, "Gus & Hal"), id: "c-1" };
  const due: Due[] = [{ key: "1", who: "Ivy and Jo", text: "Ring Jo on 07700 900123", at: { weddingId: "w-1", href: "/x" } }];

  const { sent, reveal } = askAbout([wedding], [enquiry], due, "2027-05-01", "Has Hal paid? Or ivy and jo? Email hal@example.com", DEFAULT_ALLOW.reads);

  expect(JSON.stringify(sent)).not.toMatch(/ivy|\bjo\b|gus|hal\b|07700|@/i);
  expect(sent.question).toBe("Has W2 paid? Or W1? Email (removed)");
  expect(sent.couples).toEqual([
    { code: "W1", date: "2027-06-12", due: ["Ring W1 on (removed)"] },
    { code: "W2", date: "", due: [] },
  ]);
  expect(reveal("W2 has not. W1 is fine. W9?")).toBe("Gus & Hal has not. Ivy and Jo is fine. W9?");
});

const wedding = (names: string) => [{ weddingId: "w-1", names, date: "", role: "planner" } as WeddingListingWithState];
const item = (key: string, text: string, href: string): Due => ({ key, who: "", text, at: { weddingId: "w-1", href } });
const everything = DEFAULT_ALLOW.reads;

test("one part of a longer name, or the record's own spelling of it, does not slip out", () => {
  const record = { ...newClient("w-1", "Priyanka and Tommy"), id: "c-1" };
  const { sent } = askAbout(wedding("Priya Shah & Tom Jones"), [record], [], "2027-05-01", "Has Priya or the Shah family, or Priyanka, or Jones paid?", everything);
  expect(sent.question).toBe("Has W1 or the W1 family, or W1, or W1 paid?");
});

test("what Charis may not read in Settings is not sent to her from the list either", () => {
  const record = { ...newClient("w-1", "Ivy and Jo"), id: "c-1" };
  const due: Due[] = [
    item("p", "A balance is overdue.", "/money"),
    item("t", "A task is late.", "/checklist"),
    item("s", "A table is over.", "/seating"),
    { key: "c-1:balance", who: "", text: "Your balance of £500, due", at: { client: record } },
    { key: "c-1:abc", who: "", text: "Ring the florist, due", at: { client: record } },
  ];
  const { sent } = askAbout(wedding("Ivy and Jo"), [record], due, "2027-05-01", "What is late?", { ...everything, money: false, checklist: false });
  expect(sent.couples[0]!.due).toEqual(["A table is over."]);
});
