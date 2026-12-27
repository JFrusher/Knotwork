// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let rows: Record<string, unknown>[] = [];
let allowed = true;
const notify = vi.fn(async (_alert: unknown) => {});

vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => null }));
vi.mock("@/lib/documents/supabaseStore", () => ({
  adminDocumentsClient: () => ({ from: () => ({ insert: async (row: Record<string, unknown>) => (rows.push(row), { error: null }) }) }),
}));
vi.mock("@/lib/server/ntfy", () => ({ notify: (alert: unknown) => notify(alert) }));
vi.mock("@/lib/server/rateLimit", () => ({ allow: () => allowed, FEEDBACK_LIMIT: {} }));

import { POST } from "./route";

const send = (body: unknown) => POST(new Request("http://localhost/api/feedback", { method: "POST", body: JSON.stringify(body) }));
const good = { rating: 4, topic: "seating", message: "  Lovely  ", page: "/guests" };

beforeEach(() => {
  rows = [];
  allowed = true;
  notify.mockClear();
});

test("saves a rating, trimmed, with no account when nobody is signed in", async () => {
  expect((await send(good)).status).toBe(204);
  expect(rows).toEqual([{ ...good, message: "Lovely", user_id: null }]);
});

test("refuses a rating outside 1 to 5 and an unknown topic", async () => {
  expect((await send({ ...good, rating: 6 })).status).toBe(400);
  expect((await send({ ...good, topic: "billing" })).status).toBe(400);
  expect(rows).toEqual([]);
});

test("answers 429 once the limit is spent", async () => {
  allowed = false;
  expect((await send(good)).status).toBe(429);
  expect(rows).toEqual([]);
});

test("alerts the phone with the stars and topic, never the words", async () => {
  await send(good);
  expect(notify).toHaveBeenCalledWith({ title: "New feedback", message: "4 of 5 stars, about Seating" });
});

test("still saves when the phone alert fails", async () => {
  notify.mockRejectedValueOnce(new Error("ntfy answered 429"));
  expect((await send(good)).status).toBe(204);
  expect(rows).toHaveLength(1);
});
