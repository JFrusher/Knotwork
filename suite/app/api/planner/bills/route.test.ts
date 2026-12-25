// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

const quoteId = "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c01";
const quote = { kind: "quote", number: "2026-001", date: "2026-05-01", due: "", to: "Gus and Hal", lines: [{ text: "Planning", amount: 500 }], vat: 20, notes: "Valid for a month", paid: false, deposit: 100 };
const added: unknown[] = [];

/** Just enough of the Supabase client: each table answers with what it holds. */
function from(table: string) {
  const found: Record<string, unknown> = {
    planner_payment: { data: { content: { details: "Sort 00-00-00", link: "https://pay.example/me" } }, error: null },
    planner_bills: { data: { client_id: "c1", content: quote }, error: null },
  };
  const chain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: async () => found[table],
    // The list of numbers taken: awaited without `maybeSingle`.
    then: (done: (value: unknown) => unknown) => done({ data: [], error: null }),
    insert: (row: unknown) => {
      added.push(row);
      return { select: () => ({ single: async () => ({ data: { id: "new" }, error: null }) }) };
    },
  };
  return chain;
}

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => ({ id: "me" }), serverClient: async () => ({ from }) }));
const { POST } = await import("./route");

beforeEach(() => added.splice(0));

test("an invoice made from a quote keeps its lines and notes, and gains how to pay", async () => {
  const body = JSON.stringify({ account: "me", from: quoteId, date: "2026-06-01" });
  const response = await POST(new Request("http://localhost/api/planner/bills", { method: "POST", body }));
  expect(await response.json()).toEqual({ id: "new" });
  expect(added).toEqual([
    {
      owner: "me",
      client_id: "c1",
      content: {
        kind: "invoice",
        number: "2026-001",
        date: "2026-06-01",
        due: "",
        to: "Gus and Hal",
        lines: [{ text: "Planning", amount: 500 }],
        vat: 20,
        notes: "Valid for a month\n\nSort 00-00-00",
        payLink: "https://pay.example/me",
        deposit: 100,
        paid: false,
      },
    },
  ]);
});
