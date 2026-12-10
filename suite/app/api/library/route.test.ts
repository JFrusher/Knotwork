// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let user: { id: string; email: string } | null = { id: "alice", email: "alice@example.com" };
const asked: unknown[][] = [];

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user, serverClient: async () => ({}) }));
vi.mock("@/lib/library/supabaseStore", () => ({ libraryStore: () => ({}) }));
vi.mock("@/lib/library/handlers", () => ({
  listHandler: async (...args: unknown[]) => (asked.push(["list", ...args]), { status: 200, body: { items: [] } }),
  saveHandler: async (...args: unknown[]) => (asked.push(["save", ...args]), { status: 200, body: {} }),
  getHandler: async (...args: unknown[]) => (asked.push(["get", ...args]), { status: 200, body: {} }),
  removeHandler: async (...args: unknown[]) => (asked.push(["remove", ...args]), { status: 200, body: {} }),
}));

const route = await import("./route");
const one = await import("./[id]/route");
const ID = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a90";
const at = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  user = { id: "alice", email: "alice@example.com" };
  asked.length = 0;
});

test("signed out is 401 everywhere, and nothing is read or written", async () => {
  user = null;
  const statuses = [
    (await route.GET(new Request("http://localhost/api/library"))).status,
    (await route.POST(new Request("http://localhost/api/library", { method: "POST", body: "{}" }))).status,
    (await one.GET(new Request("http://localhost"), at(ID))).status,
    (await one.DELETE(new Request("http://localhost"), at(ID))).status,
  ];
  expect(statuses).toEqual([401, 401, 401, 401]);
  expect(asked).toEqual([]);
});

test("everything is asked as the signed-in person, never as someone the request names", async () => {
  await route.GET(new Request("http://localhost/api/library?owner=bob"));
  await one.GET(new Request("http://localhost"), at(ID));
  await one.DELETE(new Request("http://localhost"), at(ID));
  expect(asked.map(([, , owner]) => owner)).toEqual(["alice", "alice", "alice"]);
});

test("an id that is not a uuid is not found, before the store is asked", async () => {
  expect((await one.GET(new Request("http://localhost"), at("../x"))).status).toBe(404);
  expect(asked).toEqual([]);
});
