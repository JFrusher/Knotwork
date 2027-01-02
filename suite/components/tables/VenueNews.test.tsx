// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { keepOwn, takeVenues } from "@/lib/tables/actions";
import { VenueNews } from "./VenueNews";

const plate = { kind: "plate" as const, name: "Plate", x: 0, y: 14.5, width: 25, height: 25, turn: 0, colour: "", brings: "venue" as const };
const old = { name: "Guest tables", place: [plate], middle: [] };
const changed = { ...old, cloth: "#000000", place: [{ ...plate, name: "Charger" }] };
const venue = vi.hoisted(() => ({ now: {} as unknown }));
vi.mock("@/components/venues/useVenuePage", () => ({ useVenuePage: () => (venue.now ? { page: { setups: [venue.now] }, problem: null } : { page: null, problem: "Gone." }) }));

afterEach(cleanup);

const from = { token: "0".repeat(32), venue: "The Barn", name: "Guest tables", taken: JSON.stringify(old) };

test("says nothing while the venue's setup is as it was taken", () => {
  venue.now = old;
  render(<VenueNews from={from} onTake={() => {}} onKeep={() => {}} onForget={() => {}} />);
  expect(screen.queryByRole("status")).toBeNull();
});

test("offers a changed setup, and either answer stops it asking", () => {
  venue.now = changed;
  const slice = { setups: [{ id: "s", name: "Ours", place: [{ ...plate, id: "i" }], middle: [], tableIds: ["t1"], from }] };
  let next = slice;
  render(<VenueNews from={from} onTake={(now) => (next = takeVenues(slice, "s", now) as typeof slice)} onKeep={(now) => (next = keepOwn(slice, "s", now) as typeof slice)} onForget={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Use their new one" }));
  expect(next.setups[0]).toMatchObject({ name: "Ours", tableIds: ["t1"], cloth: "#000000", place: [{ name: "Charger" }], from: { taken: JSON.stringify(changed) } });
  fireEvent.click(screen.getByRole("button", { name: "Keep mine" }));
  expect(next.setups[0]).toMatchObject({ place: [{ name: "Plate" }], from: { taken: JSON.stringify(changed) } });
});

test("a page that cannot be opened is said so, and can be let go", () => {
  venue.now = null;
  const forget = vi.fn();
  render(<VenueNews from={from} onTake={() => {}} onKeep={() => {}} onForget={forget} />);
  expect(screen.getByText(/Could not check The Barn/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Stop checking" }));
  expect(forget).toHaveBeenCalled();
});
