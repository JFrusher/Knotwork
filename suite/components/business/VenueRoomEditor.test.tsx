// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import VenueRoomEditor from "./VenueRoomEditor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }), usePathname: () => "/business/venue/page", useSearchParams: () => new URLSearchParams() }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;

afterEach(cleanup);

test("a venue adds a table, with no guest controls and the wedding on the device left alone", async () => {
  const before = useKnotworkStore.getState().raw;
  const changed = vi.fn();
  render(<VenueRoomEditor name="Layout 1" room={undefined} onChange={changed} onDone={() => {}} />);

  fireEvent.click(await screen.findByRole("button", { name: /^Round/ }));
  expect(Object.keys(changed.mock.lastCall![0].tables)).toHaveLength(1);

  for (const name of [/guest/i, /seating rules/i, /warnings/i, /snapshots/i, /charis/i, /share/i, /venue/i]) expect(screen.queryAllByRole("button", { name })).toEqual([]);
  expect(screen.queryByRole("complementary", { name: "Guests" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Room settings" }));
  expect(screen.queryByRole("button", { name: /seating rules/i })).toBeNull();
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(changed.mock.lastCall![0].tables).toEqual({});
  expect(useKnotworkStore.getState().raw).toBe(before);
});
