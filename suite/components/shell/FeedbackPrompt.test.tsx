import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FeedbackPrompt } from "./FeedbackPrompt";
import { useFeedbackAsk } from "@/lib/feedback/ask";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  useFeedbackAsk.setState({ asking: null });
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  useKnotworkStore.setState({ cloudStatus: "disabled" });
});

test("opens the feedback box with the sign-in question when asked", () => {
  render(<FeedbackPrompt />);
  act(() => useFeedbackAsk.getState().ask("signin-failed"));
  expect(screen.getByRole("heading", { name: "Trouble signing in?" })).toBeTruthy();
  expect((screen.getByLabelText("Something went wrong") as HTMLInputElement).checked).toBe(true);
});

test("asks after a save has been failing for five seconds, not before", () => {
  render(<FeedbackPrompt />);
  act(() => useKnotworkStore.setState({ cloudStatus: "error" }));
  act(() => void vi.advanceTimersByTime(4000));
  expect(screen.queryByRole("heading", { name: /did not save/ })).toBeNull();
  act(() => void vi.advanceTimersByTime(1500));
  expect(screen.getByRole("heading", { name: /did not save/ })).toBeTruthy();
});

test("a save that recovers within five seconds asks nothing", () => {
  render(<FeedbackPrompt />);
  act(() => useKnotworkStore.setState({ cloudStatus: "error" }));
  act(() => void vi.advanceTimersByTime(3000));
  act(() => useKnotworkStore.setState({ cloudStatus: "idle" }));
  act(() => void vi.advanceTimersByTime(5000));
  expect(useFeedbackAsk.getState().asking).toBeNull();
});
