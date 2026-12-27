import { beforeEach, expect, test, vi } from "vitest";
import type { Spare } from "./spare";

const db = new Map<string, unknown>();
const spares = new Map<string, Spare>();
/** A page closed before its save was done: the save never lands. */
let gone = false;
let broken = false;
let deaf = false;
let nextKey = 0;
let held: string[] = [];
vi.mock("./spare", () => ({
  readSpares: async () => {
    if (broken) throw new Error("refused");
    return [...structuredClone(spares)];
  },
  keepSpare: (spare: Spare) => {
    const covers = [String(nextKey++), ...held];
    for (const key of held) spares.delete(key);
    spares.set(covers[0]!, structuredClone(spare));
    held = [covers[0]!];
    return { covers, kept: Promise.resolve() };
  },
  takeSpare: (key: string) => void held.push(key),
  heldSpares: () => held,
  landedKey: (key: string) => `knotwork.landed.${key}`,
  dropSpares: async (keys: string[]) => {
    // The page went before it heard that its save landed.
    if (deaf) return new Promise<void>(() => {});
    for (const key of keys) spares.delete(key);
  },
  forgetSpares: async (weddingId: string | null) => {
    for (const [key, spare] of spares) if (spare.weddingId === weddingId) spares.delete(key);
  },
}));
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, _mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown, marks: () => string[]) => {
    const lost = gone;
    await Promise.resolve();
    const settled = settle(db.get(key), ...besides.map((other) => db.get(other)));
    // Merged, but never committed.
    if (lost) return new Promise(() => {});
    db.set(key, settled);
    for (const mark of marks()) db.set(mark, true);
  },
}));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async (key: string) => void db.delete(key),
  delMany: async (keys: string[]) => void keys.forEach((key) => db.delete(key)),
  keys: async () => [...db.keys()],
}));

const page = async () => {
  vi.resetModules();
  held = [];
  const { STORAGE_KEY, useKnotworkStore } = await import("./useKnotworkStore");
  await useKnotworkStore.getState().hydrate();
  return { store: useKnotworkStore, stored: () => db.get(STORAGE_KEY) as { guests: Record<string, { firstName: string }> } };
};
const guest = (firstName: string) => ({ firstName, lastName: "Test" });

beforeEach(async () => {
  db.clear();
  spares.clear();
  gone = broken = deaf = false;
  const { store } = await page();
  store.getState().setSlice("guests", { g1: guest("Ada") });
  await vi.waitFor(() => expect(spares.size).toBe(0));
});

test("a change whose page closed before it was stored is there at the next start, beside another tab's", async () => {
  const { store } = await page();
  gone = true;
  store.getState().setSlice("guests", { ...store.getState().raw["guests"] as object, g2: guest("Ben") });
  await new Promise((later) => setTimeout(later));
  // As the page closes, the tool hands its last edit over once more.
  store.getState().setSlice("guests", { ...store.getState().raw["guests"] as object });
  gone = false;
  const key = [...db.keys()][0]!;
  const now = db.get(key) as { guests: object };
  db.set(key, { ...now, guests: { ...now.guests, g3: guest("Cat") } });

  const next = await page();
  expect(Object.keys(next.store.getState().doc.guests).sort()).toEqual(["g1", "g2", "g3"]);
  await vi.waitFor(() => expect(Object.keys(next.stored().guests).sort()).toEqual(["g1", "g2", "g3"]));
  await vi.waitFor(() => expect(spares.size).toBe(0));
});

test("a spare of another wedding is left out of this one", async () => {
  spares.set("theirs", { document: { guests: { x: guest("Not ours") } }, base: {}, underWay: [{}], weddingId: "another", link: null, at: 0 });
  db.set("knotwork.wedding.another", {});
  const { store } = await page();
  expect(Object.keys(store.getState().doc.guests)).toEqual(["g1"]);
  // Kept while that wedding is on this device, for when it is opened again, and no longer.
  expect(spares.has("theirs")).toBe(true);
  db.delete("knotwork.wedding.another");
  await page();
  expect(spares.size).toBe(0);
});

test("a spare never writes over a newer change to the same guest", async () => {
  const { stored } = await page();
  const now = stored();
  spares.set("old", { document: { ...now, guests: { g1: guest("Adah") } }, base: { ...now, guests: { g1: guest("Ad") } }, underWay: [{}], weddingId: null, link: null, at: 0 });
  const { store } = await page();
  expect(store.getState().raw["guests"]).toMatchObject({ g1: { firstName: "Ada" } });
});

test("leaving a wedding takes its spares too, whichever wedding is open", async () => {
  spares.set("theirs", { document: {}, base: {}, underWay: [{}], weddingId: "left", link: null, at: 0 });
  spares.set("other", { document: {}, base: {}, underWay: [{}], weddingId: "kept", link: null, at: 0 });
  const { closeWedding, forgetAside } = await import("./openWedding");
  db.set("knotwork.cloud.open", "kept");
  await closeWedding("left");
  expect([...spares.keys()]).toEqual(["other"]);
  await forgetAside("kept");
  expect(spares.size).toBe(0);
});

test("spares that cannot be read, or hold nonsense, never keep the wedding from opening", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  broken = true;
  expect((await page()).store.getState().status).toBe("ready");
  broken = false;
  spares.set("bad", { document: { guests: 7, version: "9" }, base: {}, underWay: [{}], weddingId: null, link: null, at: 0 } as unknown as Spare);
  const { store } = await page();
  expect(store.getState().status).toBe("ready");
  expect(Object.keys(store.getState().doc.guests)).toEqual(["g1"]);
});

test("a change that did land, and was then undone in another tab, stays undone", async () => {
  const { store, stored } = await page();
  const before = stored();
  deaf = true;
  store.getState().setSlice("guests", { ...before.guests, g2: guest("Ben") });
  await vi.waitFor(() => expect(Object.keys(stored().guests)).toEqual(["g1", "g2"]));
  expect(spares.size).toBe(1);
  deaf = false;
  db.set([...db.keys()].find((key) => db.get(key) === stored())!, before);
  const next = await page();
  expect(Object.keys(next.store.getState().doc.guests)).toEqual(["g1"]);
  await vi.waitFor(() => expect(spares.size).toBe(0));
  expect([...db.keys()].filter((key) => key.startsWith("knotwork.landed"))).toEqual([]);
});

test("of two lost changes to one guest, the later is the one put back", async () => {
  const { stored } = await page();
  const renamed = (firstName: string, at: number): Spare => ({ document: { ...stored(), guests: { g1: guest(firstName) } }, base: stored(), underWay: [stored()], weddingId: null, link: null, at });
  spares.set("a", renamed("Early", 1));
  spares.set("b", renamed("Late", 2));
  const { store } = await page();
  expect(store.getState().raw["guests"]).toMatchObject({ g1: { firstName: "Late" } });
});

test("a partner's change that came with the lost one is not taken for a change made here", async () => {
  const { stored } = await page();
  const link = (version: number) => ({ weddingId: "w1", version, agreed: {} });
  const { LINK_KEY } = await import("@/lib/documents/cloudSync");
  db.set(LINK_KEY, link(2));
  const base = stored();
  spares.set("s", { document: { ...base, guests: { ...base.guests, g2: guest("Ben") } }, base, underWay: [base], weddingId: "w1", link: link(3), at: 1 });
  await page();
  await vi.waitFor(() => expect(db.get(LINK_KEY)).toMatchObject({ version: 3 }));
  expect(Object.keys(stored().guests)).toEqual(["g1", "g2"]);
});

test("the second of two quick changes to one guest is kept when only the first is known to be stored", async () => {
  const { stored } = await page();
  const named = (firstName: string) => ({ ...stored(), guests: { g1: guest(firstName) } });
  spares.set("s", { document: named("Adah"), base: named("Ad"), underWay: [stored()], weddingId: null, link: null, at: 1 });
  const { store } = await page();
  expect(store.getState().raw["guests"]).toMatchObject({ g1: { firstName: "Adah" } });
});

test("a change made before any account held the wedding survives choosing another", async () => {
  const { stored } = await page();
  spares.set("s", { document: { ...stored(), guests: { ...stored().guests, g2: guest("Ben") } }, base: stored(), underWay: [stored()], weddingId: null, link: null, at: 1 });
  db.set("knotwork.cloud.open", "another");
  const { store } = await page();
  expect(Object.keys(store.getState().doc.guests)).toEqual(["g1", "g2"]);
});

test("a spare says what the saves before it were sent with, as one of those may land alone", async () => {
  const { store } = await page();
  gone = true;
  store.getState().setSlice("guests", { g1: guest("Adah") });
  store.getState().setSlice("guests", { g1: guest("Adahl") });
  expect([...spares.values()].at(-1)!.underWay).toContainEqual(expect.objectContaining({ guests: { g1: guest("Adah") } }));
});
