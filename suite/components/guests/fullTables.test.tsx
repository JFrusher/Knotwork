// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { migrate } from "@jfrusher/knotwork";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { newGuest, newTable } from "@/lib/model/factories";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => "/guests", useSearchParams: () => new URLSearchParams() }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { ConfirmProvider } = await import("@/components/ui/Confirm");
const { GuestsPage } = await import("./GuestsPage");
const { AddGuestDialog } = await import("./AddGuestDialog");
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

const guest = (id: string, firstName: string, assignedTableId: string | null) => newGuest({ id, firstName, rsvpStatus: "confirmed", assignedTableId });

beforeEach(() => {
  const raw = {
    guests: { a: guest("a", "Ada", "t1"), b: guest("b", "Bea", null), c: guest("c", "Cy", null) },
    seating: { tables: { t1: newTable({ id: "t1", label: "Table 1", capacity: 1, assignedGuestIds: ["a"] }), t2: newTable({ id: "t2", label: "Table 2", capacity: 1 }) } },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<ConfirmProvider><GuestsPage /></ConfirmProvider>);
});
afterEach(cleanup);

const choice = (select: string, name: RegExp) => within(screen.getByLabelText(select)).getByRole<HTMLOptionElement>("option", { name });

const open = (name: string) => userEvent.setup().click(screen.getByRole("button", { name: `Edit ${name}` }));
const done = () => userEvent.setup().click(screen.getByRole("button", { name: "Done", hidden: true }));

test("a full table cannot be chosen for a guest, but their own can", async () => {
  await open("Bea");
  expect(choice("Bea’s table", /Table 1 — full/).disabled).toBe(true);
  expect(choice("Bea’s table", /Table 2 — 1 free/).disabled).toBe(false);
  await done();
  await open("Ada");
  expect(choice("Ada’s table", /Table 1/).disabled).toBe(false);
});

test("a table without room for all the ticked guests cannot be chosen", async () => {
  const user = userEvent.setup();
  await user.click(screen.getByLabelText("Tick Bea"));
  expect(choice("Move them to a table", /Table 2/).disabled).toBe(false);
  await user.click(screen.getByLabelText("Tick Cy"));
  expect(choice("Move them to a table", /Table 2/).disabled).toBe(true);
});

test("adding to a table that is full says so, and keeps what was typed", async () => {
  const onAdd = vi.fn(() => ["", ""]);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  cleanup();
  const box = (free: number) => <AddGuestDialog open onClose={() => {}} sides={[]} tables={[{ id: "t1", label: "Table 1", free }]} places={[]} onAdd={onAdd} />;
  const { rerender } = render(box(1));
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("First name"), "Dee");
  await user.selectOptions(screen.getByLabelText("Table"), "t1");
  rerender(box(0));
  await user.click(screen.getByRole("button", { name: "Add and next" }));
  expect(screen.getByRole("alert").textContent).toContain("Table 1 is full");
  expect(onAdd).not.toHaveBeenCalled();
});

test("a No on the list empties the chair, and one undo puts them back", async () => {
  const user = userEvent.setup();
  const seats = () => (useKnotworkStore.getState().raw["seating"] as { tables: Record<string, { assignedGuestIds: string[] }> }).tables["t1"]!.assignedGuestIds;
  await open("Ada");
  await user.selectOptions(screen.getByLabelText("Reply from Ada"), "No");
  expect(seats()).toEqual([]);
  useKnotworkStore.getState().undo();
  expect(seats()).toEqual(["a"]);
  expect(useKnotworkStore.getState().doc.guests["a"]).toMatchObject({ rsvpStatus: "confirmed", assignedTableId: "t1" });
});

test("lets a surname and email be put right on the Guests page", async () => {
  const user = userEvent.setup();
  await open("Ada");
  await user.type(screen.getByLabelText("Last name"), "Hart");
  await user.type(screen.getByLabelText("Email"), "ada@example.test");
  await done();
  const stored = (useKnotworkStore.getState().raw["guests"] as Record<string, { fullName: string; email: string }>)["a"]!;
  expect([stored.fullName, stored.email]).toEqual(["Ada Hart", "ada@example.test"]);
});
