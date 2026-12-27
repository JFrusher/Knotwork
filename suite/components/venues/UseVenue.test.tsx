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
