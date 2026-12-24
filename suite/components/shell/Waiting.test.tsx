// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useSyncPanel } from "./syncPanel";
import { Waiting } from "./Waiting";

afterEach(() => {
  cleanup();
  useRsvpLinks.setState({ links: undefined, answers: [], problem: null });
  useKnotworkStore.setState({ cloudConflicts: [] });
  useSupplierLinks.setState({ links: undefined });
});

test("nothing waiting shows nothing", () => {
  const { container } = render(<Waiting />);
  expect(container.innerHTML).toBe("");
});

test("a clash opens the choice, and only unaccepted replies are counted", () => {
  useKnotworkStore.setState({ cloudConflicts: [{} as never] });
  useRsvpLinks.setState({ links: [], answers: [{ appliedAt: null }, { appliedAt: "2026-10-01T00:00:00Z" }] as never });
  let opened = false;
  useSyncPanel.setState({ show: () => void (opened = true) });
  render(<Waiting />);
  expect(screen.getByRole("link", { name: /1 reply waiting/ }).getAttribute("href")).toBe("/guests");
  fireEvent.click(screen.getByRole("button", { name: /You both changed the same thing/ }));
  expect(opened).toBe(true);
});

test("replies that could not be read say so", () => {
  useRsvpLinks.setState({ problem: "No signal." });
  render(<Waiting />);
  expect(screen.getByRole("link", { name: /Replies could not be checked: No signal\./ })).toBeTruthy();
});

test("a supplier whose sheet changed after they confirmed is named, and others are not", () => {
  const { doc } = useKnotworkStore.getState();
  useKnotworkStore.setState({ doc: { ...doc, crew: { teams: [{ id: "band", name: "The Band" }, { id: "cake", name: "The Cake" }] } } });
  useSupplierLinks.setState({
    links: [
      { teamId: "band", confirmedAt: "2026-10-01T00:00:00Z", publishedAt: "2026-10-02T00:00:00Z" },
      { teamId: "cake", confirmedAt: "2026-10-03T00:00:00Z", publishedAt: "2026-10-02T00:00:00Z" },
    ] as never,
  });
  render(<Waiting />);
  expect(screen.getByRole("link", { name: /The Band: their sheet has changed/ }).getAttribute("href")).toBe("/delegation");
  expect(screen.queryByText(/The Cake/)).toBeNull();
});
