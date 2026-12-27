import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";

const stored = new Map<string, unknown>();
const refuse = { copies: false };
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => void stored.set(key, settle(stored.get(key), ...besides.map((other) => stored.get(other)))),
}));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => {
    if (refuse.copies && key === "knotwork.copies") throw new Error("full");
    stored.set(key, value);
  },
  del: async () => undefined,
}));

const { ConfirmProvider } = await import("@/components/ui/Confirm");
const { useKnotworkStore, flushPersist } = await import("@/lib/store/useKnotworkStore");
const { useCopies } = await import("@/lib/store/copies");
const { SyncHistory } = await import("./SyncHistory");

const guest = (id: string, firstName: string, notes: string) => ({ id, firstName, lastName: "", notes });

// jsdom has no modal dialog.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.open = false;
};

beforeEach(() => {
  stored.clear();
  refuse.copies = false;
  const raw = { ...emptyKnotwork(), guests: { g1: guest("g1", "Sam", "mine"), g2: guest("g2", "Priya", "mine") } } as unknown as Record<string, unknown>;
  useKnotworkStore.getState().replaceDocument(raw, { fromCloud: true });
  useCopies.setState({ copies: [] });
  useKnotworkStore.setState({
    weddingId: null,
    cloudStatus: "conflict",
    cloudConflicts: [
      { key: "guests/g1", slice: "guests", mine: guest("g1", "Sam", "mine"), theirs: guest("g1", "Sam", "theirs") },
      { key: "guests/g2", slice: "guests", mine: guest("g2", "Priya", "mine"), theirs: undefined },
    ],
  });
  render(
    <ConfirmProvider>
      <SyncHistory open onClose={() => undefined} />
    </ConfirmProvider>,
  );
});
afterEach(async () => {
  cleanup();
  await flushPersist();
});

const guests = () => useKnotworkStore.getState().raw["guests"] as Record<string, { notes: string }>;

test("all of theirs is taken in one press, with this device's wedding kept first", async () => {
  fireEvent.click(screen.getByRole("button", { name: "Use all 2 of theirs" }));
  await waitFor(() => expect(useKnotworkStore.getState().cloudStatus).toBe("idle"));
  expect(Object.keys(guests())).toEqual(["g1"]);
  expect(guests()["g1"]?.notes).toBe("theirs");
  expect(Object.keys(useCopies.getState().copies[0]?.document["guests"] as object)).toEqual(["g1", "g2"]);
});

test("all of yours is kept in one press", async () => {
  fireEvent.click(screen.getByRole("button", { name: "Keep all 2 of yours" }));
  await waitFor(() => expect(useKnotworkStore.getState().cloudStatus).toBe("idle"));
  expect(guests()["g1"]?.notes).toBe("mine");
  expect(Object.keys(guests())).toEqual(["g1", "g2"]);
});

test("nothing is replaced when the copy cannot be kept", async () => {
  refuse.copies = true;
  fireEvent.click(screen.getByRole("button", { name: "Use all 2 of theirs" }));
  expect((await screen.findByRole("alert")).textContent).toContain("nothing has changed");
  expect(useKnotworkStore.getState().cloudConflicts).toHaveLength(2);
  expect(guests()["g1"]?.notes).toBe("mine");
});

test("a saved version that will not load says so, and can be tried again", async () => {
  let asked = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes("/history?")) {
      return Response.json({ entries: ["v2", "v1"].map((id) => ({ id, savedAt: "2026-12-01T10:00:00Z", savedBy: null, yours: true })) });
    }
    asked += 1;
    return asked === 1 ? new Response("{}", { status: 500 }) : Response.json({ document: emptyKnotwork() });
  }));
  useKnotworkStore.setState({ weddingId: "w1", cloudStatus: "idle", cloudConflicts: [] });
  const putBack = async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Put this version back" }));
    fireEvent.click(await screen.findByRole("button", { name: "Put it back" }));
  };

  await putBack();
  expect((await screen.findByRole("alert")).textContent).toContain("could not be loaded");
  expect(screen.getAllByRole("button", { name: "What changed" })).toHaveLength(2);
  await putBack();
  await waitFor(() => expect(Object.keys(guests())).toEqual([]));
  vi.unstubAllGlobals();
});
