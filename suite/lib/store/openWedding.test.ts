import { beforeEach, expect, test, vi } from "vitest";

const db = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  update: async (key: string, change: (old: unknown) => unknown) => void db.set(key, change(db.get(key))),
  // Slower than the reads, so work running beside it gets in between.
  del: async (key: string) => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    db.delete(key);
  },
  setMany: async (entries: Array<[string, unknown]>) => entries.forEach(([key, value]) => db.set(key, value)),
  keys: async () => [...db.keys()],
}));

const { closeWedding, openWedding, putAside } = await import("./openWedding");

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

test("a wedding opened in another tab while one is being left keeps its copy", async () => {
  // As the browser's own: one holder at a time, in the order asked.
  let last: Promise<unknown> = Promise.resolve();
  vi.stubGlobal("navigator", { locks: { request: (_name: string, work: () => Promise<unknown>) => (last = last.then(work)) } });
  db.set("knotwork.document", { event: { coupleNames: "A" } });
  db.set("knotwork.cloud.link", linkTo("A"));
  db.set("knotwork.cloud.open", "A");
  db.set("knotwork.wedding.B", { document: { event: { coupleNames: "B" } }, link: linkTo("B") });

  const left = closeWedding("A");
  // By now it has looked at what is open, and is removing it.
  await new Promise((resolve) => setTimeout(resolve, 7));
  await openWedding("B");
  await left;
  vi.unstubAllGlobals();

  expect(db.get("knotwork.document")).toEqual({ event: { coupleNames: "B" } });
  expect(db.get("knotwork.cloud.link")).toEqual(linkTo("B"));
  expect(db.has("knotwork.wedding.A")).toBe(false);
});

test("the last edit of a closing tab is put aside at once, not after another tab has finished", async () => {
  vi.stubGlobal("navigator", { locks: { request: () => new Promise(() => {}) } });
  db.set("knotwork.wedding.A", { document: { event: { coupleNames: "old" } }, link: linkTo("A") });

  void putAside({ event: { coupleNames: "last" } }, linkTo("A"));
  vi.unstubAllGlobals();

  expect(db.get("knotwork.wedding.A")).toEqual({ document: { event: { coupleNames: "last" } }, link: linkTo("A") });
});

test("a wedding left meanwhile leaves nothing at all behind when a tab still on it puts it aside", async () => {
  await putAside({ event: { coupleNames: "A" } }, linkTo("A"));
  expect(db.has("knotwork.wedding.A")).toBe(false);
});
