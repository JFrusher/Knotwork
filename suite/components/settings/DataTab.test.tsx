// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";

const stored = new Map<string, unknown>();
vi.mock("@/lib/store/device", () => ({
  device: undefined,
  saveSettled: async (key: string, mine: unknown, besides: string[], settle: (...seen: unknown[]) => unknown) => void stored.set(key, settle(stored.get(key), ...besides.map((other) => stored.get(other)))),
}));
vi.mock("idb-keyval", () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => void stored.set(key, value),
  del: async (key: string) => void stored.delete(key),
}));
// The other panels on the tab have their own tests.
vi.mock("@/components/shell/GuestLinkPanel", () => ({ GuestLinkPanel: () => null }));
vi.mock("@/components/shell/KeptCopies", () => ({ KeptCopies: () => null }));

const { ConfirmProvider } = await import("@/components/ui/Confirm");
const { useKnotworkStore, flushPersist } = await import("@/lib/store/useKnotworkStore");
const { useCopies } = await import("@/lib/store/copies");
const { DataTab } = await import("./DataTab");

// jsdom has no modal dialog.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.open = false;
};

const names = () => (useKnotworkStore.getState().raw["event"] as { coupleNames?: string } | undefined)?.coupleNames ?? "";

beforeEach(() => {
  stored.clear();
  useCopies.setState({ copies: [] });
  const doc = emptyKnotwork();
  useKnotworkStore.getState().replaceDocument({ ...doc, event: { ...doc.event, coupleNames: "Alex & Sam" } }, { fromCloud: true });
  useKnotworkStore.setState({ weddingId: null, cloudStatus: "disabled" });
});
afterEach(async () => {
  cleanup();
  await flushPersist();
});

const restoreAnEmptyFile = () => {
  const view = render(
    <ConfirmProvider>
      <DataTab />
    </ConfirmProvider>,
  );
  fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files: [new File(["{}"], "settings.json")] } });
};

test("restoring a file asks first, saying what is in it", async () => {
  restoreAnEmptyFile();
  expect((await screen.findByText(/replaces the wedding open now/)).textContent).toContain("A wedding with no names yet");
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(names()).toBe("Alex & Sam");
  expect(useCopies.getState().copies).toHaveLength(0);
});

test("the wedding a restore replaces is kept as a copy", async () => {
  restoreAnEmptyFile();
  fireEvent.click(await screen.findByRole("button", { name: "Restore it" }));
  await waitFor(() => expect(names()).toBe(""));
  expect(useCopies.getState().copies[0]?.document["event"]).toMatchObject({ coupleNames: "Alex & Sam" });
});

test("nothing can be exported or restored until the wedding has opened, and an unreadable one still can", () => {
  const buttons = ["Export backup", "Restore from file", "Export as a template"];
  const disabled = () => buttons.map((name) => (screen.getByRole("button", { name }) as HTMLButtonElement).disabled);
  useKnotworkStore.setState({ status: "loading" });
  render(
    <ConfirmProvider>
      <DataTab />
    </ConfirmProvider>,
  );
  expect(disabled()).toEqual([true, true, true]);
  act(() => useKnotworkStore.setState({ status: "error", error: "It could not be read." }));
  expect(disabled()).toEqual([false, false, false]);
  act(() => useKnotworkStore.setState({ status: "ready", error: null }));
  expect(disabled()).toEqual([false, false, false]);
});
