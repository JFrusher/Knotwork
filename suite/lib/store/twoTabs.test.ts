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
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: (key: string, _mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) =>
    inTurn(() => void disk.set(key, structuredClone(settle(structuredClone(disk.get(key)), ...besides.map((other) => disk.get(other)))))),
}));
vi.mock("idb-keyval", () => ({
  get: (key: string) => inTurn(() => structuredClone(disk.get(key))),
  set: (key: string, value: unknown) => {
    const kept = structuredClone(value);
    return inTurn(() => void disk.set(key, kept));
  },
  del: (key: string) => inTurn(() => void disk.delete(key)),
}));

/** The channels of this test's tabs, closed at its end as a closed tab's is. */
const channels: BroadcastChannel[] = [];
const Channel = BroadcastChannel;
vi.stubGlobal("BroadcastChannel", class extends Channel {
  constructor(name: string) {
    super(name);
    channels.push(this);
  }
});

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

afterEach(async () => {
  // The tabs of one test finish what they are writing before the next begins.
  channels.splice(0).forEach((channel) => channel.close());
  for (let last; last !== line; await pause(50)) last = line;
  disk.clear();
});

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

test("a tab that saved while another's word was being read keeps what it saved", async () => {
  const one = await tab();
  const other = await tab();
  for (const id of ["a", "b", "c", "d", "e", "f"]) {
    add(one, id);
    add(other, `${id}2`);
    await pause(3);
  }
  const all = ["a", "a2", "b", "b2", "c", "c2", "d", "d2", "e", "e2", "f", "f2"];
  await vi.waitFor(() => expect(guestsOf(one.getState().raw).sort()).toEqual(all), { timeout: 3000 });
  await vi.waitFor(() => expect(guestsOf(other.getState().raw).sort()).toEqual(all), { timeout: 3000 });
});

test("a restored file replaces the wedding whole, a section this version does not know included", async () => {
  const one = await tab();
  one.getState().replaceDocument({ guests: { a: { id: "a" } }, future: { x: 1 } });
  await pause(60);
  one.getState().replaceDocument({ guests: { b: { id: "b" } } });
  await pause(60);
  const kept = disk.get("knotwork.document") as Record<string, unknown>;
  expect(guestsOf(kept)).toEqual(["b"]);
  expect(kept).not.toHaveProperty("future");
});

test("a tab opened before there was a wedding here takes in the names another tab gives it, and keeps them", async () => {
  const one = await tab();
  const other = await tab();
  one.getState().setSlice("event", { coupleNames: "Ada & Bo" });
  await vi.waitFor(() => expect(other.getState().raw.event).toMatchObject({ coupleNames: "Ada & Bo" }));
  add(other, "a");
  await vi.waitFor(() => expect(guestsOf(one.getState().raw)).toEqual(["a"]));
  expect(disk.get("knotwork.document")).toMatchObject({ event: { coupleNames: "Ada & Bo" } });
});

test("a section only a newer version knows follows the tab that changed it", async () => {
  disk.set("knotwork.document", { guests: {}, future: { x: 1 } });
  const one = await tab();
  const other = await tab();
  one.getState().replaceDocument({ ...one.getState().raw, future: { x: 2 } });
  await vi.waitFor(() => expect(other.getState().raw.future).toEqual({ x: 2 }));
  add(other, "a");
  await vi.waitFor(() => expect(guestsOf(one.getState().raw)).toEqual(["a"]));
  expect(disk.get("knotwork.document")).toMatchObject({ future: { x: 2 } });
});

test("a note of which wedding was last opened that is out of date does not stop this one saving", async () => {
  disk.set("knotwork.document", { guests: {} });
  disk.set("knotwork.cloud.link", { weddingId: "w1", version: 1, agreed: {} });
  disk.set("knotwork.cloud.open", "none");
  const one = await tab();
  one.setState({ weddingId: "w1" });
  add(one, "a");
  await vi.waitFor(() => expect(guestsOf(disk.get("knotwork.document") as Record<string, unknown>)).toEqual(["a"]));
});

test("two tabs seating someone at the same table leave the guests and the table agreeing", async () => {
  const guest = (id: string, table: string | null = null) => ({ id, firstName: id, assignedTableId: table, assignedSeatId: null });
  const table = (...ids: string[]) => ({ tables: { t: { id: "t", name: "One", capacity: 8, assignedGuestIds: ids } } });
  disk.set("knotwork.document", { guests: { a: guest("a"), b: guest("b") }, seating: table() });
  const one = await tab();
  const other = await tab();
  one.getState().setSlices([["guests", { a: guest("a", "t"), b: guest("b") }], ["seating", table("a")]]);
  other.getState().setSlices([["guests", { a: guest("a"), b: guest("b", "t") }], ["seating", table("b")]]);
  await vi.waitFor(() => expect(one.getState().raw).toEqual(other.getState().raw));
  await pause(100);
  const kept = disk.get("knotwork.document") as { guests: Record<string, { assignedTableId: string | null }>; seating: ReturnType<typeof table> };
  const seated = Object.keys(kept.guests).filter((id) => kept.guests[id]!.assignedTableId === "t").sort();
  expect([...kept.seating.tables.t.assignedGuestIds].sort()).toEqual(seated);
});
