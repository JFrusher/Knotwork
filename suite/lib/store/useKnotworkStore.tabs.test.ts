import { beforeEach, expect, test, vi } from "vitest";

const disk = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => disk.get(key),
  set: async (key: string, value: unknown) => void disk.set(key, value),
  del: async (key: string) => void disk.delete(key),
  keys: async () => [...disk.keys()],
}));

const { useKnotworkStore, STORAGE_KEY } = await import("./useKnotworkStore");
const { emptyKnotwork } = await import("@jfrusher/knotwork");

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
  disk.clear();
  const doc = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", error: null, weddingId: null, raw: doc as unknown as Record<string, unknown>, doc, past: [], future: [] });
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
  vi.stubGlobal("location", { ...globalThis.location, assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  disk.set("knotwork.cloud.open", "w2");
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w2");
  await settle();
  vi.unstubAllGlobals();

  expect(assign).toHaveBeenCalledWith("/open/w2");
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
  vi.stubGlobal("location", { ...globalThis.location, assign });
  useKnotworkStore.setState({ weddingId: "w1", raw: withGuest("mine") });
  // Another tab swapped to w2 after this wedding's save was announced, before it was heard.
  disk.set("knotwork.cloud.open", "w2");
  disk.set("knotwork.cloud.link", { weddingId: "w2", version: 3, agreed: {} });
  disk.set(STORAGE_KEY, withGuest("theirs"));
  other.postMessage("w1");
  await settle();
  vi.unstubAllGlobals();

  expect(useKnotworkStore.getState().raw.guests).toEqual({ mine: { id: "mine" } });
  expect(assign).toHaveBeenCalledWith("/open/w2");
  other.close();
});
