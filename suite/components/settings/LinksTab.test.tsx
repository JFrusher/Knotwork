// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useHelperLinks } from "@/lib/helpers/links";
import { useGuestLink } from "@/lib/share/guestLink";
import { useSiteLink } from "@/lib/site/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { LinksTab } from "./LinksTab";

vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({}) }));

afterEach(cleanup);

const row = (name: string) => screen.getByRole("heading", { name }).closest("li")!.textContent;

test("without an account every link is off, and it says how to get one", () => {
  render(<ConfirmProvider><LinksTab /></ConfirmProvider>);
  expect(screen.getAllByText("Off")).toHaveLength(5);
  expect(screen.getByRole("link", { name: "sign in" })).toBeTruthy();
});

test("the seat finder link is made here, once there is an account to hold it", () => {
  useKnotworkStore.setState({ weddingId: null });
  const { rerender } = render(<ConfirmProvider><LinksTab /></ConfirmProvider>);
  expect(screen.queryByRole("button", { name: "Publish a link" })).toBeNull();
  useKnotworkStore.setState({ weddingId: "w1" });
  useGuestLink.setState({ link: null });
  rerender(<ConfirmProvider><LinksTab /></ConfirmProvider>);
  expect(screen.getByRole("button", { name: "Publish a link" })).toBeTruthy();
});

test("each link says whether it is on, off, still being read or unreadable", () => {
  useKnotworkStore.setState({ weddingId: "w1" });
  useGuestLink.setState({ link: {} as never });
  useSiteLink.setState({ link: null });
  useHelperLinks.setState({ links: [{}, {}] as never, problem: null });
  render(<ConfirmProvider><LinksTab /></ConfirmProvider>);
  expect(row("Seat finder")).toContain("On");
  expect(row("Wedding website")).toContain("Off");
  expect(row("Helper links")).toContain("On for 2 helpers");
  expect(row("Supplier links")).toContain("Checking…");

  cleanup();
  useSiteLink.setState({ link: undefined, problem: "No signal." });
  render(<ConfirmProvider><LinksTab /></ConfirmProvider>);
  expect(screen.getByRole("alert").textContent).toBe("Could not check: No signal.");
});
