/**
 * Two tabs on one wedding: two real stores, one device's storage and the real
 * channel between them. Whatever the timing, no tab's edit is ever lost.
 */
import { afterEach, expect, test, vi } from "vitest";

/** One storage for both tabs, answering a moment later and in the order asked, as IndexedDB does. */
const disk = new Map<string, unknown>();
let line: Promise<unknown> = Promise.resolve();
const inTurn = <T>(work: () => T): Promise<T> => {
  const done = line.then(() => new Promise((resolve) => setTimeout(resolve, 1))).then(work);
  line = done.catch(() => {});
  return done;
};
vi.mock("idb-keyval", () => ({
  get: (key: string) => inTurn(() => structuredClone(disk.get(key))),
  set: (key: string, value: unknown) => {
    const kept = structuredClone(value);
    return inTurn(() => void disk.set(key, kept));
  },
  update: (key: string, change: (old: unknown) => unknown) => inTurn(() => void disk.set(key, structuredClone(change(structuredClone(disk.get(key)))))),
  del: (key: string) => inTurn(() => void disk.delete(key)),
}));

type Store = (typeof import("./useKnotworkStore"))["useKnotworkStore"];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const guestsOf = (raw: Record<string, unknown>) => Object.keys((raw.guests ?? {}) as object).sort();

async function tab(): Promise<Store> {
  vi.resetModules();
  const { useKnotworkStore } = await import("./useKnotworkStore");
  await useKnotworkStore.getState().hydrate();
  return useKnotworkStore;
}
const add = (store: Store, id: string) => store.getState().setSlice("guests", { ...(store.getState().raw.guests as object), [id]: { id, firstName: id } });

afterEach(() => disk.clear());

// The gap between the two edits, in thousandths of a second.
test.each([0, 1, 2, 3, 4, 5, 6, 8, 12])("edits in two tabs %i ms apart are both kept, in both tabs and on the device", async (gap) => {
  const one = await tab();
  const other = await tab();
  add(one, "a");
  await pause(60);
  add(other, "b");
  await pause(gap);
  add(one, "c");

  const everywhere = () => [one.getState().raw, other.getState().raw, disk.get("knotwork.document") as Record<string, unknown>].map(guestsOf);
  await vi.waitFor(() => expect(everywhere()).toEqual([["a", "b", "c"], ["a", "b", "c"], ["a", "b", "c"]]), { timeout: 3000 });
  // And it stays so.
  await pause(100);
  expect(everywhere()).toEqual([["a", "b", "c"], ["a", "b", "c"], ["a", "b", "c"]]);
});

test("a guest deleted in one tab stays deleted when the other tab saves next", async () => {
  const one = await tab();
  const other = await tab();
  add(one, "a");
  add(one, "b");
  await vi.waitFor(() => expect(guestsOf(other.getState().raw)).toEqual(["a", "b"]));
  one.getState().setSlice("guests", { a: { id: "a", firstName: "a" } });
  add(other, "c");
  await vi.waitFor(() => expect(guestsOf(disk.get("knotwork.document") as Record<string, unknown>)).toEqual(["a", "c"]));
  await vi.waitFor(() => expect([one, other].map((store) => guestsOf(store.getState().raw))).toEqual([["a", "c"], ["a", "c"]]));
});

test("another wedding opened on this device is never mixed into this tab's", async () => {
  const one = await tab();
  one.setState({ weddingId: "w1" });
  add(one, "a");
  await pause(60);
  const theirs = { guests: { z: { id: "z" } } };
  disk.set("knotwork.document", theirs);
  disk.set("knotwork.cloud.open", "w2");
  disk.set("knotwork.cloud.link", { weddingId: "w2", version: 1, agreed: {} });
  add(one, "b");
  await pause(60);
  expect(disk.get("knotwork.document")).toEqual(theirs);
  expect(guestsOf(one.getState().raw)).toEqual(["a", "b"]);
});
