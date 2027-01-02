// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { SupplierDay } from "./SupplierDay";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a session that has ended asks them to sign in, rather than saying the booking is gone", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
  render(<SupplierDay token="token" charis={false} />);
  expect(await screen.findByRole("link", { name: "Sign in" })).toBeTruthy();
});

test("a link that is not among their bookings says so", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ links: [] })));
  render(<SupplierDay token="token" charis={false} />);
  expect(await screen.findByText(/not among your bookings/)).toBeTruthy();
});
