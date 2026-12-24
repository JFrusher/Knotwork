import { expect, test, vi } from "vitest";

const writes = vi.fn();
vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({
  currentUser: async () => ({ id: "b" }),
  serverClient: async () => ({
    from: () => ({
      upsert: async (row: unknown) => (writes(row), { error: null }),
      delete: () => ({ eq: async (_: string, owner: string) => (writes(owner), { error: null }) }),
    }),
  }),
}));

const { PUT, DELETE } = await import("./route");
const brand = { name: "Rowan Lane", contact: "", website: "", colour: "#d4af37", logo: "" };
const ask = (method: string, body: unknown) => new Request("https://example.test/api/planner/brand", { method, body: JSON.stringify(body) });

test("a page opened under another account writes and deletes nothing", async () => {
  expect((await PUT(ask("PUT", { account: "a", brand }))).status).toBe(409);
  expect((await DELETE(ask("DELETE", { account: "a" }))).status).toBe(409);
  expect(writes).not.toHaveBeenCalled();
  expect((await PUT(ask("PUT", { account: "b", brand }))).status).toBe(200);
  expect(writes).toHaveBeenCalledWith({ owner: "b", content: brand });
});
