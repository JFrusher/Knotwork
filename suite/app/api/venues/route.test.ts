// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

const saved = vi.hoisted(() => ({ row: null as { content: { layouts: { room: unknown }[] } } | null }));

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({
  currentUser: async () => ({ id: "venue" }),
  serverClient: async () => ({
    from: () => ({
      // One row, last saved at "now": only a write that names that moment lands.
      update: () => ({ eq: () => ({ eq: (_: string, at: string) => ({ select: async () => ({ data: at === "now" ? [{ token: "t" }] : [], error: null }) }) }) }),
      insert: (row: typeof saved.row) => {
        saved.row = row;
        return { select: () => ({ single: async () => ({ data: { token: "t" }, error: null }) }) };
      },
    }),
  }),
}));

const { PUT } = await import("./route");
const put = (layouts: unknown[], headers = {}) =>
  PUT(new Request("http://localhost/api/venues", { method: "PUT", headers, body: JSON.stringify({ name: "The Barn", maxGuests: null, stock: [], layouts }) }));

beforeEach(() => {
  saved.row = null;
});

test("a published layout keeps only the room: no guest list, nobody in a chair", async () => {
  const room = {
    guests: [{ name: "Sam Example" }],
    settings: { pixelsPerUnit: 1, note: "Sam Example" },
    tables: { a: { label: "Table 1", seatMode: "seat", assignedGuestIds: ["g1", null], notes: "Sam Example, nut allergy" } },
  };
  expect((await put([{ name: "Dinner", room }])).status).toBe(200);
  expect(saved.row!.content.layouts).toEqual([{ name: "Dinner", room: { settings: { pixelsPerUnit: 1 }, tables: { a: { label: "Table 1", seatMode: "seat", assignedGuestIds: [null, null] } } } }]);
});

test("a table too big to draw is refused", async () => {
  expect((await put([{ name: "Huge", room: { tables: { a: { capacity: 1e8 } } } }])).status).toBe(400);
});

test("a layout with no tables is refused", async () => {
  expect((await put([{ name: "Empty", room: { tables: {} } }])).status).toBe(400);
  expect(saved.row).toBeNull();
});

test("a page typed over an older one is refused, not put in place of the newer", async () => {
  expect((await put([], { "if-match": "now" })).status).toBe(200);
  expect((await put([], { "if-match": "earlier" })).status).toBe(409);
  expect(saved.row).toBeNull();
});
