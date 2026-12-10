import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { PinBox } = await import("./PinBox");

afterEach(cleanup);

function wedding(seatingBrief?: unknown) {
  const raw = {
    ...emptyKnotwork(),
    guests: {
      a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", groupId: "uni" },
      b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed", groupId: "uni" },
      c: { id: "c", firstName: "Cal", rsvpStatus: "confirmed", groupId: "uni" },
    },
    seating: { groups: { uni: { id: "uni", name: "Uni" } }, tables: { t1: { id: "t1", label: "Table 1", capacity: 2 }, t2: { id: "t2", label: "Table 2", capacity: 4 } } },
    ...(seatingBrief ? { seatingBrief } : {}),
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}
const pins = () => (useKnotworkStore.getState().raw["seatingBrief"] as { pins: Record<string, string> }).pins;
const open = () => fireEvent.click(screen.getByRole("button", { name: /^Pins/ }));
const pinGroup = (table: string) => {
  fireEvent.change(screen.getByLabelText("Pin who"), { target: { value: "group:uni" } });
  fireEvent.change(screen.getByLabelText("to table"), { target: { value: table } });
  fireEvent.click(screen.getByRole("button", { name: "Pin" }));
};

test("pins a whole group to a table, in one undo step", async () => {
  wedding();
  render(<PinBox />);
  open();
  await act(async () => pinGroup("t2"));
  expect(pins()).toEqual({ a: "t2", b: "t2", c: "t2" });
  expect(useKnotworkStore.getState().past).toHaveLength(1);
  expect(screen.getByRole("button", { name: /^Pins \(3\)/ })).toBeTruthy();
});

test("says why a group that does not fit cannot be pinned, and writes nothing", async () => {
  wedding();
  render(<PinBox />);
  open();
  await act(async () => pinGroup("t1"));
  expect(screen.getByRole("alert").textContent).toBe("Table 1 has 2 seats, and 3 would be pinned to it.");
  expect(useKnotworkStore.getState().raw["seatingBrief"]).toEqual({});
  expect(useKnotworkStore.getState().past).toHaveLength(0);
});

test("unpins one guest and leaves the others", async () => {
  wedding({ pins: { a: "t2", b: "t2" } });
  render(<PinBox />);
  open();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Unpin Ann" })));
  expect(pins()).toEqual({ b: "t2" });
});

test("shows a pin to a table that is gone as stale, with a way to remove it", async () => {
  wedding({ pins: { a: "gone" } });
  render(<PinBox />);
  open();
  expect(screen.getByText(/Ann → a table that is gone/).textContent).toMatch(/that table is gone, so I ignore it/);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove pin for Ann" })));
  expect(pins()).toEqual({});
});
