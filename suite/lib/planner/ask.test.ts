import { expect, test } from "vitest";
import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { askAbout } from "./ask";
import { newClient } from "./clients";
import type { Due } from "./fortnight";

test("names and contact details stay in the browser, and come back into the answer", () => {
  const wedding = { weddingId: "w-1", names: "Ivy and Jo", date: "2027-06-12", role: "planner" } as WeddingListingWithState;
  const enquiry = { ...newClient(null, "Gus & Hal"), id: "c-1" };
  const due: Due[] = [{ key: "1", who: "Ivy and Jo", text: "Ring Jo on 07700 900123", at: { weddingId: "w-1", href: "/x" } }];

  const { sent, reveal } = askAbout([wedding], [enquiry], due, "2027-05-01", "Has Hal paid? Or ivy and jo? Email hal@example.com");

  expect(JSON.stringify(sent)).not.toMatch(/ivy|\bjo\b|gus|hal\b|07700|@/i);
  expect(sent.question).toBe("Has W2 paid? Or W1? Email (removed)");
  expect(sent.couples).toEqual([
    { code: "W1", date: "2027-06-12", due: ["Ring W1 on (removed)"] },
    { code: "W2", date: "", due: [] },
  ]);
  expect(reveal("W2 has not. W1 is fine. W9?")).toBe("Gus & Hal has not. Ivy and Jo is fine. W9?");
});
