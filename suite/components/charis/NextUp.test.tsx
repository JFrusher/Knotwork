import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

vi.mock("@/lib/model/nextSteps", () => ({
  nextSteps: () => ({ items: [], all: [{ id: "unseated", severity: "advisory", message: "No place cards yet.", href: "/stationery", action: "Make them" }] }),
}));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { DEFAULT_ALLOW } = await import("@/lib/assistant/allow");
const { setAllow } = await import("@/lib/assistant/useAllow");
const { useTip } = await import("@/lib/tips/useTip");
const { NextUp } = await import("./NextUp");
const { TipCard } = await import("@/components/shell/TipCard");

afterEach(() => {
  cleanup();
  localStorage.clear();
  setAllow(DEFAULT_ALLOW);
});

function screenIs(wide: boolean) {
  window.matchMedia = vi.fn(() => ({ matches: wide, addEventListener: () => {}, removeEventListener: () => {} })) as never;
}

function wedding() {
  const raw = { ...emptyKnotwork(), guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "pending" } } };
  useKnotworkStore.setState({ status: "ready", weddingId: null, raw, doc: migrate(raw), past: [], future: [] });
}

test("on a phone, a step that needs a wider screen says so and offers no link", () => {
  wedding();
  screenIs(false);
  render(<NextUp onGo={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "What’s next?" }));
  expect(screen.getByText("On a laptop or tablet")).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
});

test("nothing is recorded as offered while there is nowhere to show it", () => {
  wedding();
  const { result } = renderHook(() => useTip(false));
  expect(result.current.offered).toBeNull();
  expect(localStorage.getItem("knotwork.tips.device")).toBeNull();
  expect(localStorage.getItem("knotwork.spotlight.device")).toBeNull();
});

test("at Chat only a tip offers no change to the wedding", async () => {
  screenIs(true);
  const raw = { ...emptyKnotwork(), event: { date: "2099-06-01" }, guests: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`g${i}`, { id: `g${i}`, firstName: `G${i}`, rsvpStatus: "pending" }])) };
  useKnotworkStore.setState({ status: "ready", weddingId: null, raw, doc: migrate(raw), past: [], future: [] });
  render(<TipCard onGo={() => {}} />);
  expect(screen.getByRole("button", { name: /^Add / })).toBeTruthy();
  cleanup();
  setAllow({ ...DEFAULT_ALLOW, level: "chat" });
  render(<TipCard onGo={() => {}} />);
  expect(screen.getByRole("link", { name: "What is it?" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Add / })).toBeNull();
});
