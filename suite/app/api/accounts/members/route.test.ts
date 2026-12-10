// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let user: { id: string; email: string } | null = { id: "alice", email: "alice@example.com" };
const asked: unknown[][] = [];

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user, serverClient: async () => ({}) }));
vi.mock("@/lib/accounts/handlers", () => ({
  peopleHandler: async (...args: unknown[]) => (asked.push(args), { status: 200, body: { people: [] } }),
  removeMemberHandler: async (...args: unknown[]) => (asked.push(args), { status: 200, body: {} }),
}));
vi.mock("@/lib/accounts/supabaseStore", () => ({ accountsStore: () => ({}) }));

const route = await import("./route");
const WEDDING = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a90";
const BOB = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a92";
const remove = (body: string) => route.DELETE(new Request("http://localhost/api/accounts/members", { method: "DELETE", body }));

beforeEach(() => {
  user = { id: "alice", email: "alice@example.com" };
  asked.length = 0;
});

test("signed out is 401 for both, and nothing is asked of the store", async () => {
  user = null;
  expect((await route.GET(new Request(`http://localhost/api/accounts/members?wedding=${WEDDING}`))).status).toBe(401);
  expect((await remove("{}")).status).toBe(401);
  expect(asked).toEqual([]);
});

test("removing someone needs a wedding and a person, and acts as the caller", async () => {
  expect((await remove("{}")).status).toBe(400);
  expect((await remove("{")).status).toBe(400);
  expect((await remove(JSON.stringify({ weddingId: WEDDING, userId: BOB }))).status).toBe(200);
  expect(asked[0]).toEqual([expect.anything(), WEDDING, "alice", BOB]);
});
