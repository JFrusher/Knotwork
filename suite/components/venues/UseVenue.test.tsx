// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { afterEach, expect, test, vi } from "vitest";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { UseVenue } from "./UseVenue";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("./useVenuePage", () => ({
  useVenuePage: () => ({ page: { name: "The Barn", layouts: [], stock: [], maxGuests: 80 }, problem: null }),
  drawLayout: () => null,
}));

afterEach(cleanup);

test("a new phone that cannot reach the account does not say nobody is coming", () => {
  const doc = emptyKnotwork();
  useKnotworkStore.setState({ status: "ready", doc, raw: doc as unknown as Record<string, unknown>, weddingId: null, cloudStatus: "error", cloudUnstarted: true });
  render(<UseVenue token="t" index={null} />);
  expect(screen.queryByText(/0 coming/)).toBeNull();
  expect(screen.getByText(/could not be opened just now/)).toBeTruthy();
  expect((screen.getByRole("button", { name: /Check my plan/ }) as HTMLButtonElement).disabled).toBe(true);
});

test("it says whose wedding this is for, and that a list with nobody on it is empty rather than that nobody is coming", () => {
  const empty = emptyKnotwork();
  const doc = { ...empty, event: { ...empty.event, coupleNames: "Alex & Sam" } };
  useKnotworkStore.setState({ status: "ready", doc, raw: doc as unknown as Record<string, unknown>, weddingId: "w1", cloudStatus: "idle", cloudUnstarted: false });
  render(<UseVenue token="t" index={null} />);
  expect(screen.getByText("For the wedding of Alex & Sam.")).toBeTruthy();
  expect(screen.getByText(/You have no guests on your list yet\. The Barn seats 80\./)).toBeTruthy();
});
