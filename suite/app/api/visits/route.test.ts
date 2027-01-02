// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let hosted = true;
let calls: unknown[] = [];
let allowed = true;
let user: { id: string } | null = null;

vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user }));
vi.mock("@/lib/documents/supabaseStore", () => ({
  adminDocumentsClient: () => ({ rpc: async (name: string, args: unknown) => (calls.push([name, args]), { error: null }) }),
}));
vi.mock("@/lib/env", () => ({ onVercel: () => hosted }));
vi.mock("@/lib/server/rateLimit", () => ({ allow: () => allowed, VISIT_LIMIT: {} }));

import { POST } from "./route";

const send = (body: unknown, agent = "Mozilla/5.0 (Windows NT 10.0)") =>
  POST(new Request("http://localhost/api/visits", { method: "POST", headers: { "user-agent": agent }, body: JSON.stringify(body) }));

beforeEach(() => {
  calls = [];
  allowed = true;
  user = null;
  hosted = true;
});

test("counts a step, and whether it was a phone, keeping nothing else", async () => {
  expect((await send({ step: "/seating", example: true }, "Mozilla/5.0 (iPhone) Mobile/15E148")).status).toBe(204);
  expect((await send({ step: "example-opened", example: true })).status).toBe(204);
  expect(calls).toEqual([
    ["count_visit", { p_step: "/seating", p_phone: true, p_example: true }],
    ["count_visit", { p_step: "example-opened", p_phone: false, p_example: true }],
  ]);
});

test("does not count people signed in, or bots", async () => {
  expect((await send({ step: "/", example: false }, "Mozilla/5.0 (compatible; Googlebot/2.1)")).status).toBe(204);
  user = { id: "u1" };
  expect((await send({ step: "/", example: false })).status).toBe(204);
  expect(calls).toEqual([]);
});

test("refuses a step that is not on the list, and a spent limit", async () => {
  expect((await send({ step: "/rsvp/secret", example: false })).status).toBe(400);
  allowed = false;
  expect((await send({ step: "/", example: false })).status).toBe(429);
  expect(calls).toEqual([]);
});

test("a copy hosted off Vercel counts nothing", async () => {
  hosted = false;
  expect((await send({ step: "/", example: false })).status).toBe(204);
  expect(calls).toEqual([]);
});
