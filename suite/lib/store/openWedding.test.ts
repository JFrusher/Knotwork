import { beforeEach, expect, test, vi } from "vitest";

const db = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
  setMany: async (entries: Array<[string, unknown]>) => entries.forEach(([key, value]) => db.set(key, value)),
  keys: async () => [...db.keys()],
}));

const { closeWedding, openWedding } = await import("./openWedding");

beforeEach(() => {
  db.clear();
  localStorage.clear();
});

const linkTo = (weddingId: string) => ({ weddingId, version: 3, agreed: {} });

test("opened straight after the rename, the wedding being left is put aside, not mistaken for the one opened", async () => {
  // A device last used before the rename: wedding A, under the old keys.
  db.set("trousseau.document", { event: { coupleNames: "A" } });
  db.set("trousseau.cloud.link", linkTo("A"));

  await openWedding("B");

  expect(db.get("knotwork.wedding.A")).toEqual({ document: { event: { coupleNames: "A" } }, link: linkTo("A") });
  expect(db.get("knotwork.document")).toBeUndefined();
  expect(db.get("knotwork.cloud.link")).toBeUndefined();
  expect(db.get("knotwork.cloud.open")).toBe("B");
});

test("leaving a wedding removes its own copies, never the one another tab has open", async () => {
  db.set("knotwork.wedding.A", { document: {}, link: linkTo("A") });
  db.set("knotwork.document", { event: { coupleNames: "B" } });
  db.set("knotwork.cloud.link", linkTo("B"));

  await closeWedding("A");

  expect(db.has("knotwork.wedding.A")).toBe(false);
  expect(db.get("knotwork.document")).toEqual({ event: { coupleNames: "B" } });
});
