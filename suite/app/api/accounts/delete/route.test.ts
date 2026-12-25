// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { memoryStore } from "@/lib/accounts/store";

const store = memoryStore();
let currentUserResult: { id: string; email: string } | null = { id: "user-1", email: "a@example.com" };

// No SUPABASE_SERVICE_ROLE_KEY unless a test sets one, so the route stops with
// a 500 before it removes anything — fine for a rate-limit test, which only
// needs a non-401/429 shape past the throttle.
let serviceKey: string | undefined;
const removed: string[] = [];
let deletedUsers: string[] = [];

vi.mock("@/lib/env", () => ({
  accountsConfigured: () => true,
  env: () => ({ SUPABASE_URL: serviceKey ? "https://x.supabase.co" : undefined, SUPABASE_SERVICE_ROLE_KEY: serviceKey }),
}));
vi.mock("@/lib/documents/weddingFiles", () => ({ removeWeddingFiles: async (_admin: unknown, id: string) => void removed.push(id) }));
const filesGone: string[] = [];
vi.mock("@/lib/planner/files", () => ({ removeAllFiles: async (_admin: unknown, owner: string) => void filesGone.push(owner) }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { admin: { deleteUser: async (id: string) => (deletedUsers.push(id), { error: null }) } } }),
}));
vi.mock("@/lib/accounts/serverClient", () => ({
  currentUser: async () => currentUserResult,
  serverClient: async () => ({}),
}));
vi.mock("@/lib/accounts/supabaseStore", () => ({ accountsStore: () => store }));

const { POST } = await import("./route");
const request = () => new Request("http://localhost/api/accounts/delete", { method: "POST" });

beforeEach(() => {
  currentUserResult = { id: `user-${Math.random()}`, email: "a@example.com" };
  serviceKey = undefined;
  removed.length = 0;
  deletedUsers = [];
});

test("account deletion past the limit is throttled, per account", async () => {
  // CREATE_LIMIT is 5 an hour. Every call here reaches the store cleanup and
  // then stops at the missing service-role key (mocked env has neither), so
  // calls 1-5 land on that same 500, distinctly from the 429 call 6 must get.
  for (let i = 0; i < 5; i += 1) {
    const response = await POST(request());
    expect(response.status).toBe(500);
  }
  const sixth = await POST(request());
  expect(sixth.status).toBe(429);
});

test("a wedding going with its last member has its files removed; one a partner still shares keeps them", async () => {
  serviceKey = "service";
  const me = currentUserResult!.id;
  const alone = await store.createWedding(me, "planner");
  const shared = await store.createWedding(me, "planner");
  await store.createWedding("someone-else", "partner");
  // A second member on `shared`, so it outlives this account.
  const invite = await store.createInvite(shared.id, me, null, "partner");
  await store.acceptInvite(invite.token, "partner-2");

  const response = await POST(request());

  expect(response.status).toBe(200);
  expect(removed).toEqual([alone.id]);
  expect(filesGone).toContain(me);
  expect(deletedUsers).toEqual([me]);
});

test("a wedding held only by me and my assistant goes with me, files included", async () => {
  serviceKey = "service";
  const me = currentUserResult!.id;
  const wedding = await store.createWedding(me, "planner");
  const invite = await store.createInvite(wedding.id, me, null, "assistant");
  await store.acceptInvite(invite.token, "assistant-1");

  expect((await POST(request())).status).toBe(200);
  expect(removed).toEqual([wedding.id]);
});

test("with no service-role key nothing is removed, the wedding included", async () => {
  const me = currentUserResult!.id;
  const wedding = await store.createWedding(me, "partner");
  expect((await POST(request())).status).toBe(500);
  expect(removed).toEqual([]);
  expect((await store.membershipsOf(me)).map((m) => m.weddingId)).toEqual([wedding.id]);
});
