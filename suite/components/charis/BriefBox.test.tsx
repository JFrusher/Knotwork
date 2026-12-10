import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { BriefBox } = await import("./BriefBox");

afterEach(cleanup);

function wedding(seatingBrief: unknown) {
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" } },
    seating: { tables: { t1: { id: "t1", label: "T1", capacity: 4 } } },
    seatingBrief,
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}
const stored = () => useKnotworkStore.getState().raw["seatingBrief"] as { answers: Record<string, string>; rules: unknown[]; skipped: boolean };
const open = () => fireEvent.click(screen.getByRole("button", { name: /^Seating answers/ }));

test("shows nothing until there is something to show", () => {
  wedding({});
  const { container } = render(<BriefBox />);
  expect(container.textContent).toBe("");
});

test("lists answers and wishes, and removes a wish in one undo step", async () => {
  wedding({ answers: { kids: "either" }, rules: [{ kind: "kids", mode: "either", by: "kids" }, { kind: "topTable", guestIds: ["a"], by: "wishes" }] });
  render(<BriefBox />);
  open();
  expect(screen.getByText(/Whatever works best/)).toBeTruthy();
  expect(screen.getByText("Ann: the top table")).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /Remove wish: Ann/ })));
  expect(stored().rules).toEqual([{ kind: "kids", mode: "either", by: "kids" }]);
  expect(useKnotworkStore.getState().past).toHaveLength(1);
});

test("asking again clears the answers and un-skips, so the questions come back", async () => {
  wedding({ answers: { kids: "either" }, skipped: true, rules: [{ kind: "kids", mode: "either", by: "kids" }] });
  render(<BriefBox />);
  open();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ask me the questions again" })));
  expect(stored()).toMatchObject({ answers: {}, skipped: false, rules: [] });
});
