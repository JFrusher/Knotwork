// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SupplierSheet } from "./SupplierSheet";

vi.mock("@/lib/share/crypto", () => ({
  importShareKey: vi.fn(),
  unseal: vi.fn(async () => ({ supplier: "Band", arrival: "", people: [], jobs: [], before: [], wedding: { names: "Alex & Sam", venue: "", date: "" }, calendar: { events: [] } })),
}));

beforeEach(() => { window.location.hash = "#k=key"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test.each([
  [404, /This link is not live/],
  [500, /could not be opened just now/],
])("a supplier link answering %i says so", async (status, said) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
  render(<SupplierSheet token="token" charis={false} />);
  expect(await screen.findByText(said)).toBeTruthy();
});

test("a confirm that never gets there says so", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ publishedAt: "2026-10-07T12:00:00Z", confirmedAt: null })).mockRejectedValue(new Error("offline")));
  render(<SupplierSheet token="token" charis={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
  expect((await screen.findByRole("alert")).textContent).toContain("did not go through");
});

test("a sheet that changed but cannot be read again stays on the screen", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ publishedAt: "2026-10-07T12:00:00Z", confirmedAt: null }))
    .mockResolvedValueOnce(Response.json({ error: "This has just changed." }, { status: 409 }))
    .mockResolvedValue(new Response("{}", { status: 500 })));
  render(<SupplierSheet token="token" charis={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
  expect(await screen.findByText(/new details could not be opened/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Confirm" })).toBeTruthy();
});

test("the sheet tells a venue where to make its page", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ publishedAt: "2026-10-07T12:00:00Z", confirmedAt: null })));
  render(<SupplierSheet token="token" charis={false} />);
  expect((await screen.findByRole("link", { name: "Make your venue page" })).getAttribute("href")).toBe("/venues");
});
