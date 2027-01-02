import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SeatSearch } from "./FindMySeat";

afterEach(cleanup);

test("a guest seated only at a later sitting is not told they have no table", () => {
  render(
    <SeatSearch
      snapshot={{ coupleNames: "", venueName: "", date: "", publishedAt: "2027-01-01", guests: [{ name: "Ada Byron", table: null, seat: null, also: "Dinner: Elm" }], tables: null }}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Your name" }), { target: { value: "Ada" } });
  expect(screen.getByText("Dinner: Elm")).toBeTruthy();
  expect(screen.queryByText(/No table yet/)).toBeNull();
});

test("a guest sees their table lit in each sitting's room", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const table = (id: string, label: string) => ({ id, label, x: 200, y: 200, type: "round", capacity: 6, rotation: 0 });
  render(
    <SeatSearch
      snapshot={{
        coupleNames: "",
        venueName: "",
        date: "",
        publishedAt: "2027-01-01",
        guests: [{ name: "Ada Byron", table: "Oak", tableId: "t1", seat: null, at: [{ table: "Elm", tableId: "d1", seat: null }] }],
        tables: [table("t1", "Oak")],
        sittings: [{ name: "Dinner", tables: [table("d1", "Elm")], room: { pixelsPerUnit: 20, animate: false, markSeat: false, spaces: [], zones: [] } }],
      }}
    />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Your name" }), { target: { value: "Ada" } });
  expect(screen.getByRole("img", { name: "The room: First sitting. Oak is highlighted." })).toBeTruthy();
  expect(screen.getByRole("img", { name: "The room: Dinner. Elm is highlighted." })).toBeTruthy();
});
