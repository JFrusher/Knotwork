import { render } from "@testing-library/react";
import { act } from "react";
import { expect, test, vi } from "vitest";

const disk = new Map<string, unknown>();
let broken = true;
vi.mock("idb-keyval", () => ({
  get: async (key: string) => disk.get(key),
  set: async (key: string, value: unknown) => {
    if (broken) throw new Error("disk full");
    disk.set(key, value);
  },
  update: async (key: string, change: (old: unknown) => unknown) => {
    if (broken) throw new Error("disk full");
    disk.set(key, change(disk.get(key)));
  },
  del: async (key: string) => void disk.delete(key),
  keys: async () => [...disk.keys()],
}));

const { StoreHydrator } = await import("./StoreHydrator");
const { useKnotworkStore } = await import("./useKnotworkStore");
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

test("once a failed save has worked, the page goes to the wedding now open without being asked to stay", async () => {
  const leaving = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  // The browser asks the moment the address changes.
  const asked: boolean[] = [];
  vi.stubGlobal("location", { pathname: "/", assign: () => asked.push(leaving()) });
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", away: false, startCloudSync: async () => {} });
  render(<StoreHydrator />);
  disk.set("knotwork.cloud.open", "w2");
  disk.set("knotwork.wedding.w1", { document: {}, link: { weddingId: "w1", version: 1, agreed: {} } });
  const other = new BroadcastChannel("knotwork.document");
  other.postMessage("w2");
  await settle();
  expect(leaving()).toBe(true);

  broken = false;
  useKnotworkStore.getState().setSlice("event", { coupleNames: "A" });
  await settle();
  other.close();
  expect(asked).toEqual([false]);
});
