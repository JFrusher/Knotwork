// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let user: { id: string; email: string } | null = { id: "alice", email: "alice@example.com" };
const asked: unknown[][] = [];

const removedFiles: string[] = [];
let members: Array<{ userId: string; role: string }> = [];
vi.mock("@/lib/env", () => ({ accountsConfigured: () => true, env: () => ({ SUPABASE_URL: "http://db", SUPABASE_SERVICE_ROLE_KEY: "k" }) }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/documents/weddingFiles", () => ({ removeWeddingFiles: async (_admin: unknown, id: string) => void removedFiles.push(id) }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user, serverClient: async () => ({}) }));
vi.mock("@/lib/accounts/handlers", () => ({
  peopleHandler: async (...args: unknown[]) => (asked.push(args), { status: 200, body: { people: [] } }),
  removeMemberHandler: async (...args: unknown[]) => (asked.push(args), { status: 200, body: {} }),
}));
vi.mock("@/lib/accounts/supabaseStore", () => ({ accountsStore: () => ({ membersOf: async () => members }) }));

const route = await import("./route");
const WEDDING = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a90";
const BOB = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a92";
const remove = (body: string) => route.DELETE(new Request("http://localhost/api/accounts/members", { method: "DELETE", body }));

beforeEach(() => {
  user = { id: "alice", email: "alice@example.com" };
  asked.length = 0;
  removedFiles.length = 0;
  members = [{ userId: BOB, role: "partner" }, { userId: "alice", role: "planner" }];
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
  expect(asked[0]).toEqual([expect.anything(), WEDDING, "alice", BOB, false]);
  await remove(JSON.stringify({ weddingId: WEDDING, userId: BOB, renewLinks: true }));
  expect(asked[1]).toEqual([expect.anything(), WEDDING, "alice", BOB, true]);
});

test("the last one to leave clears the wedding's files first; leaving with others still on it does not", async () => {
  user = { id: BOB, email: "bob@example.com" };
  await remove(JSON.stringify({ weddingId: WEDDING, userId: BOB }));
  expect(removedFiles).toEqual([]);
  members = [{ userId: BOB, role: "partner" }];
  await remove(JSON.stringify({ weddingId: WEDDING, userId: BOB }));
  expect(removedFiles).toEqual([WEDDING]);
});

test("the last partner or planner out takes the wedding's files too, though assistants are still on it", async () => {
  user = { id: BOB, email: "bob@example.com" };
  members = [{ userId: BOB, role: "planner" }, { userId: "carol", role: "assistant" }];
  await remove(JSON.stringify({ weddingId: WEDDING, userId: BOB }));
  expect(removedFiles).toEqual([WEDDING]);
});

test("someone not on the wedding clears none of its files", async () => {
  user = { id: BOB, email: "bob@example.com" };
  // What row-level security shows a non-member: nobody.
  members = [];
  await remove(JSON.stringify({ weddingId: WEDDING, userId: BOB }));
  expect(removedFiles).toEqual([]);
});
