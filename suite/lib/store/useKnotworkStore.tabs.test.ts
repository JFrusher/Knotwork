import { beforeEach, expect, test, vi } from "vitest";

const disk = new Map<string, unknown>();
let write: () => Promise<void> = async () => {};
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => {
    const next = settle(disk.get(key), ...besides.map((other) => disk.get(other)));
    await write();
    disk.set(key, next);
  },
}));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => disk.get(key),
  set: async (key: string, value: unknown) => {
    await write();
    disk.set(key, value);
  },
  update: async (key: string, change: (old: unknown) => unknown) => {
    const next = change(disk.get(key));
    await write();
    disk.set(key, next);
  },
  del: async (key: string) => void disk.delete(key),
  keys: async () => [...disk.keys()],
}));

const { useKnotworkStore, STORAGE_KEY } = await import("./useKnotworkStore");
const { emptyKnotwork } = await import("@jfrusher/knotwork");

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
  disk.clear();
  const doc = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", error: null, weddingId: null, cloudVersion: null, cloudAgreed: {}, away: false, readAs: null, saveError: null, raw: doc as unknown as Record<string, unknown>, doc, past: [], future: [] });
});

test("an edit made in another tab shows up here instead of being overwritten by the next edit", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const theirs = { ...(emptyKnotwork() as unknown as Record<string, unknown>), guests: { g1: { id: "g1" } } };
  // What the other tab does: write to the shared storage, then say so.
  disk.set(STORAGE_KEY, theirs);
  other.postMessage(null);
  await settle();

  expect((useKnotworkStore.getState().raw as Record<string, unknown>).guests).toEqual({ g1: { id: "g1" } });
  other.close();
});

test("a write here tells the other tabs", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const heard = new Promise((resolve) => other.addEventListener("message", resolve, { once: true }));
  useKnotworkStore.getState().setSlice("event", { coupleNames: "A" });
  await heard;
  other.close();
});

const withGuest = (id: string) => ({ ...(emptyKnotwork() as unknown as Record<string, unknown>), guests: { [id]: { id } } });

test("a tab on another wedding goes to the one now open, and never takes its guests in", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w2");
  await settle();
  vi.unstubAllGlobals();

  expect(assign).toHaveBeenCalledWith("/open/w2?next=%2F");
  expect(useKnotworkStore.getState().raw.guests).toEqual({ mine: { id: "mine" } });
  other.close();
});

test("a tab left on another wedding cannot write that over the one now open", async () => {
  const other = new BroadcastChannel("knotwork.document");
  useKnotworkStore.setState({ weddingId: "w2", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w1");
  await settle();

  expect(useKnotworkStore.getState().raw.guests).toEqual({ mine: { id: "mine" } });
  expect(disk.get(STORAGE_KEY)).toEqual(withGuest("mine"));
  other.close();
});

test("a late word from this wedding's other tab does not bring in the one just opened", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  // Another tab swapped to w2 after this wedding's save was announced, before it was heard.
  disk.set("knotwork.cloud.open", "w2");
  disk.set("knotwork.cloud.link", { weddingId: "w2", version: 3, agreed: {} });
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w1");
  await settle();
  vi.unstubAllGlobals();

  expect(useKnotworkStore.getState().raw.guests).toEqual({ mine: { id: "mine" } });
  expect(assign).toHaveBeenCalledWith("/open/w2?next=%2F");
  other.close();
});

test("a tab giving way keeps its last edits with its own wedding, and leaves the open one's copy and link alone", async () => {
  const other = new BroadcastChannel("knotwork.document");
  vi.stubGlobal("location", { pathname: "/", assign: vi.fn() });
  const w2Link = { weddingId: "w2", version: 3, agreed: {} };
  useKnotworkStore.setState({ weddingId: "w1", cloudVersion: 5, cloudAgreed: { event: "x" }, raw: withGuest("mine") });
  await settle();
  disk.set("knotwork.cloud.open", "w2");
  // As the swap leaves it.
  disk.set("knotwork.wedding.w1", { document: withGuest("before"), link: { weddingId: "w1", version: 5, agreed: {} } });
  disk.set("knotwork.cloud.link", w2Link);
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w2");
  await settle();
  // What a tool hands over as the page goes, and the answer to a save already out.
  useKnotworkStore.getState().setSlice("event", { coupleNames: "A" });
  useKnotworkStore.setState({ cloudVersion: 6 });
  await settle();
  vi.unstubAllGlobals();

  expect(disk.get("knotwork.wedding.w1")).toMatchObject({
    document: { guests: { mine: { id: "mine" } }, event: { coupleNames: "A" } },
    link: { weddingId: "w1", version: 5, agreed: { event: "x" } },
  });
  expect(disk.get(STORAGE_KEY)).toEqual(withGuest("theirs"));
  expect(disk.get("knotwork.cloud.link")).toEqual(w2Link);
  other.close();
});

test("the wedding just opened has no link yet: a late word from this one's tab still does not bring it in", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/guests", assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w1");
  await settle();
  vi.unstubAllGlobals();

  expect(useKnotworkStore.getState().raw.guests).toEqual({ mine: { id: "mine" } });
  expect(assign).toHaveBeenCalledWith("/open/w2?next=%2Fguests");
  other.close();
});

test("leaving refused after another wedding was opened puts this one aside, not over it", async () => {
  vi.stubGlobal("location", { pathname: "/", assign: vi.fn() });
  useKnotworkStore.setState({ weddingId: "w1", cloudVersion: 5, away: "leaving", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  // As the swap leaves it.
  disk.set("knotwork.wedding.w1", { document: withGuest("before"), link: { weddingId: "w1", version: 5, agreed: {} } });
  disk.set(STORAGE_KEY, withGuest("theirs"));
  useKnotworkStore.setState({ away: false });
  await settle();
  vi.unstubAllGlobals();

  expect(disk.get(STORAGE_KEY)).toEqual(withGuest("theirs"));
  expect(disk.get("knotwork.wedding.w1")).toMatchObject({ document: withGuest("mine") });
});

test("a tab giving way goes only once its work is kept: a write that fails says so and stays", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  // As the swap leaves it.
  disk.set("knotwork.wedding.w1", { document: withGuest("before"), link: { weddingId: "w1", version: 5, agreed: {} } });
  disk.set(STORAGE_KEY, withGuest("theirs"));
  write = () => Promise.reject(new Error("disk full"));
  other.postMessage("w2");
  await settle();
  expect(assign).not.toHaveBeenCalled();
  expect(useKnotworkStore.getState().saveError).toContain("disk full");

  const finish: (() => void)[] = [];
  write = () => new Promise((resolve) => finish.push(resolve));
  useKnotworkStore.getState().setSlice("event", { coupleNames: "Early" });
  await settle();
  // Typed while the last write is still out: that one finishing is not enough to go on.
  useKnotworkStore.getState().setSlice("event", { coupleNames: "A" });
  await settle();
  expect(finish).toHaveLength(2);
  finish[0]!();
  await settle();
  expect(assign).not.toHaveBeenCalled();
  finish[1]!();
  await settle();
  write = async () => {};
  vi.unstubAllGlobals();

  expect(assign).toHaveBeenCalledTimes(1);
  // Or the browser would ask "leave site?" about work that is saved.
  expect(useKnotworkStore.getState().saveError).toBeNull();
  expect(disk.get("knotwork.wedding.w1")).toMatchObject({ document: { guests: { mine: { id: "mine" } }, event: { coupleNames: "A" } } });
  other.close();
});

test("a tab still starting on another wedding goes to the one now open, and never writes over it", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  disk.set("knotwork.cloud.open", "w1");
  disk.set(STORAGE_KEY, withGuest("mine"));
  useKnotworkStore.setState({ status: "idle" });
  await useKnotworkStore.getState().hydrate();
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w1");
  await settle();
  vi.unstubAllGlobals();

  expect(disk.get(STORAGE_KEY)).toEqual(withGuest("theirs"));
  expect([...disk.keys()].filter((key) => key.startsWith("knotwork.wedding."))).toEqual([]);
  expect(assign).toHaveBeenCalledWith("/open/w2?next=%2F");
  other.close();
});

test("leaving refused: what is typed while the open wedding is looked up is not written over by the older copy", async () => {
  useKnotworkStore.setState({ weddingId: "w1", away: "leaving", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w1");
  useKnotworkStore.setState({ away: false });
  useKnotworkStore.setState({ raw: withGuest("newer") });
  await settle();

  expect(disk.get(STORAGE_KEY)).toEqual(withGuest("newer"));
});

test("a tab that had fallen behind does not put its older copy aside over the newer one", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("old") });
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  const newer = { document: withGuest("newer"), link: { weddingId: "w1", version: 5, agreed: {} } };
  disk.set("knotwork.wedding.w1", newer);
  // Another tab's edit to this wedding, then the swap: both heard only now.
  other.postMessage("w1");
  other.postMessage("w2");
  await settle();
  vi.unstubAllGlobals();

  expect(disk.get("knotwork.wedding.w1")).toEqual(newer);
  expect(assign).toHaveBeenCalledWith("/open/w2?next=%2F");
  other.close();
});

test("a wedding left meanwhile is not put back on this device by a tab still on it", async () => {
  const other = new BroadcastChannel("knotwork.document");
  const assign = vi.fn();
  vi.stubGlobal("location", { pathname: "/", assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w2");
  await settle();
  vi.unstubAllGlobals();

  expect(disk.has("knotwork.wedding.w1")).toBe(false);
  expect(assign).toHaveBeenCalledWith("/open/w2?next=%2F");
  other.close();
});
