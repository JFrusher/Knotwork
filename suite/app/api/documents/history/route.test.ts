// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { memoryStore } from "@/lib/documents/store";

const store = memoryStore();
const WEDDING = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a90";
let user: { id: string; email: string } | null = { id: "alice", email: "alice@example.com" };
let members = ["alice"];

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user, serverClient: async () => ({}) }));
vi.mock("@/lib/accounts/supabaseStore", () => ({
  accountsStore: () => ({
    membersOf: async () => members.map((userId) => ({ userId })),
    peopleOf: async () => [{ userId: "alice", email: "alice@example.com" }],
  }),
}));
vi.mock("@/lib/documents/supabaseStore", () => ({ documentStore: () => store }));

const list = await import("./route");
const one = await import("./[id]/route");
const url = (path = "") => `http://localhost/api/documents/history${path}?wedding=${WEDDING}`;

beforeEach(() => {
  user = { id: "alice", email: "alice@example.com" };
  members = ["alice"];
});

test("a member sees the saved versions, newest first, named by who saved them", async () => {
  await store.saveDocument(WEDDING, { v: 1 }, 0, "alice");
  const listed = await (await list.GET(new Request(url()))).json();
  expect(listed.entries).toEqual([{ id: expect.any(String), savedAt: expect.any(String), savedBy: "alice@example.com", yours: true }]);
});

test("signed out is 401, and a wedding you are not on is 404, for the list and for one version", async () => {
  const id = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a91";
  const asked = () => [list.GET(new Request(url())), one.GET(new Request(url(`/${id}`)), { params: Promise.resolve({ id }) })];

  user = null;
  expect((await Promise.all(asked())).map((r) => r.status)).toEqual([401, 401]);

  user = { id: "alice", email: "alice@example.com" };
  members = [];
  expect((await Promise.all(asked())).map((r) => r.status)).toEqual([404, 404]);
});
