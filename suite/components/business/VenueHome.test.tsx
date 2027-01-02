// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { newShareKey, seal } from "@/lib/share/crypto";
import { VenueHome } from "./VenueHome";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a booking over the venue's tables is listed as needing them, with what is laid", async () => {
  const { key, encoded } = await newShareKey();
  const table = (id: string) => ({ id, type: "round" });
  const sheet = { wedding: { names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary" }, supplier: "Venue", room: { tables: [table("a"), table("b")] }, numbers: { coming: 16 } };
  const link = { token: "token", key: encoded, ...(await seal(key, sheet)), publishedAt: "2027-01-01", confirmedAt: null };
  const page = { name: "The Old Granary", maxGuests: 100, stock: [{ type: "round", size: "", seats: 8, quantity: 1 }], layouts: [] };
  vi.stubGlobal("fetch", (url: string) => Promise.resolve(Response.json(url === "/api/venues" ? { page: { content: page } } : { links: [link] })));

  render(<VenueHome />);

  expect(await screen.findByText(/The plan has 2 round tables. Your page lists 1./)).toBeTruthy();
  expect(screen.getByText("16 coming · Tables: 2 Round")).toBeTruthy();
});
