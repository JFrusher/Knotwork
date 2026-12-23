// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useSyncPanel } from "./syncPanel";
import { Waiting } from "./Waiting";

afterEach(() => {
  cleanup();
  useRsvpLinks.setState({ links: undefined, answers: [], problem: null });
  useKnotworkStore.setState({ cloudConflicts: [] });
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
