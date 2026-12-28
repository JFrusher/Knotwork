// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { WeddingList } from "./WeddingList";
import type { WeddingListingWithState as WeddingListing } from "@/lib/accounts/handlers";

const wedding = (over: Partial<WeddingListing>): WeddingListing => ({
  weddingId: "w",
  role: "planner",
  names: "",
  date: "",
  savedAt: "2026-09-28T09:00:00Z",
  state: { left: 0, blocking: 0, next: null, owed: 0, currency: null, pressing: [] },
  ...over,
});

afterEach(cleanup);

describe("a planner's list of clients", () => {
  it("shows what a couple still owes in their own currency", () => {
    render(<WeddingList open={null} weddings={[wedding({ names: "Robin & Kit", state: { left: 0, blocking: 0, next: null, owed: 2000, currency: "USD", pressing: [] } })]} />);
    expect(screen.getByRole("listitem").textContent).toContain("$2,000 still to pay");
  });

  it("puts the soonest wedding first and one with no date last, each with how it stands", () => {
    render(
      <WeddingList
        open="b"
        weddings={[
          wedding({ weddingId: "a", names: "Later & Co", date: "2029-05-01" }),
          wedding({ weddingId: "u", names: "Undated & Co" }),
          wedding({
            weddingId: "b",
            names: "Robin & Kit",
            date: "2028-06-01",
            state: { left: 3, blocking: 1, next: "Two group shots point at someone who no longer exists.", owed: 1700, currency: null, pressing: [] },
          }),
        ]}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => within(row).getAllByText(/&/)[0]!.textContent)).toEqual(["Robin & Kit", "Later & Co", "Undated & Co"]);
    expect(rows[0]!.textContent).toContain("Next: Two group shots point at someone who no longer exists. (and 2 more)");
    expect(rows[0]!.textContent).toContain("£1,700 still to pay");
    expect(rows[0]!.textContent).toContain("Open here");
    expect(rows[1]!.textContent).toContain("Nothing left that spans the tools.");
    expect(within(rows[1]!).getByRole("link", { name: "Open" }).getAttribute("href")).toBe("/open/a");
  });

  it("puts weddings already past below those to come, latest first", () => {
    render(
      <WeddingList
        open={null}
        weddings={[
          wedding({ weddingId: "old", names: "Old & Co", date: "2020-05-01" }),
          wedding({ weddingId: "u", names: "Undated & Co" }),
          wedding({ weddingId: "recent", names: "Recent & Co", date: "2021-05-01" }),
          wedding({ weddingId: "next", names: "Next & Co", date: "2099-05-01" }),
        ]}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => within(row).getAllByText(/&/)[0]!.textContent)).toEqual(["Next & Co", "Undated & Co", "Recent & Co", "Old & Co"]);
  });

  it("offers to leave a client's wedding, but not the one open here", () => {
    const onLeave = vi.fn();
    render(<WeddingList open="b" onLeave={onLeave} weddings={[wedding({ weddingId: "a", names: "A & B" }), wedding({ weddingId: "b", names: "C & D" })]} />);
    expect(screen.getAllByRole("button", { name: "Leave" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(onLeave).toHaveBeenCalledWith(expect.objectContaining({ weddingId: "a" }));
  });
});
