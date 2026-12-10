import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/seating" }));
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useCharis } = await import("./useCharis");
const { SeatingGuide } = await import("./SeatingGuide");

afterEach(cleanup);

function wedding() {
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" }, b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed" } },
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 4 } } },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}

test("starting opens her, docked to the side, with the guide on", () => {
  useCharis.setState({ open: false, docked: false, guide: false });
  useCharis.getState().startSeating();
  expect(useCharis.getState()).toMatchObject({ open: true, docked: true, guide: true });
  useCharis.getState().endSeating();
  expect(useCharis.getState().guide).toBe(false);
});

test("opens on what will happen, and Start leads to the first question", async () => {
  wedding();
  render(<SeatingGuide onClose={() => {}} reply={() => null} />);
  expect(screen.getByText(/your 2 guests in four steps/)).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start" })));
  expect(screen.getByText("Where should the children sit?")).toBeTruthy();
  expect(screen.getByText(/Questions 0 of/)).toBeTruthy();
});

test("How it works brings the introduction back, and Back to chat closes", async () => {
  wedding();
  let closed = false;
  render(<SeatingGuide onClose={() => (closed = true)} reply={() => null} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /How it works/ })));
  expect(screen.getByText(/in four steps/)).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /Back to chat/ })));
  expect(closed).toBe(true);
});

test("Start again clears the answers and asks the first question", async () => {
  wedding();
  const raw = useKnotworkStore.getState().raw;
  const withAnswers = { ...raw, seatingBrief: { answers: { kids: "with-parents" }, rules: [], emphasis: "families-tight", pins: [], skipped: false } };
  useKnotworkStore.setState({ raw: withAnswers, doc: migrate(withAnswers) });
  render(<SeatingGuide onClose={() => {}} reply={() => null} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start again" })));
  expect(screen.getByText(/Questions 0 of/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
});
