import { expect, test, vi } from "vitest";

const writes = vi.fn();
let brand: { owner: string } | null = null;
vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({
  currentUser: async () => ({ id: "b" }),
  serverClient: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: brand, error: null }) }) }),
      upsert: async (row: unknown) => (writes(row), { error: null }),
    }),
  }),
}));

const { PUT } = await import("./route");
const save = (published: boolean) =>
  PUT(new Request("https://example.test/api/planner/page", { method: "PUT", body: JSON.stringify({ account: "b", slug: "rowan-lane", published, page: { about: "", offers: [], reviews: [] } }) }));

test("a page is not shown to the public until it has a name, which the public page is found by", async () => {
  const refused = await save(true);
  expect(refused.status).toBe(409);
  expect(((await refused.json()) as { error: string }).error).toContain("Your name and logo");
  expect(writes).not.toHaveBeenCalled();
  // Kept back from the public, it saves without one.
  expect((await save(false)).status).toBe(200);
  brand = { owner: "b" };
  expect((await save(true)).status).toBe(200);
  expect(writes).toHaveBeenLastCalledWith(expect.objectContaining({ published: true }));
});
