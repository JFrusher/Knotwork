import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";

const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { SeatingInterview } = await import("./SeatingInterview");
const { QUESTIONS } = await import("@/lib/seating/questions");

afterEach(cleanup);

function wedding(seatingBrief?: unknown) {
  const raw = {
    ...emptyKnotwork(),
    guests: {
      a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", groupId: "uni" },
      b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed" },
    },
    seating: { groups: { uni: { id: "uni", name: "Uni" } }, tables: { t1: { id: "t1", label: "Table 1", capacity: 4 } } },
    ...(seatingBrief ? { seatingBrief } : {}),
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
}
const stored = () => useKnotworkStore.getState().raw["seatingBrief"] as { answers: Record<string, string>; rules: unknown[] };

test("shows the first unanswered question", () => {
  wedding();
  render(<SeatingInterview />);
  expect(screen.getByText("Where should the children sit?")).toBeTruthy();
});

test("choosing writes the answer, as one undo step, and shows the next question", async () => {
  wedding();
  render(<SeatingInterview />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "With their parents" })));
  expect(stored().answers).toEqual({ kids: "with-parents" });
  expect(stored().rules).toEqual([{ kind: "kids", mode: "with-parents", by: "kids" }]);
  expect(useKnotworkStore.getState().past).toHaveLength(1);
  expect(screen.getByText(QUESTIONS[1]!.ask)).toBeTruthy();
});

test("a pick question with nobody picked says so and saves nothing", async () => {
  wedding({ answers: { kids: "either", sides: "mix", emphasis: "even-tables" } });
  render(<SeatingInterview />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, let me pick" })));
  expect(screen.getByRole("alert").textContent).toMatch(/at least one guest/);
  expect(stored().answers["topTable"]).toBeUndefined();
});

test("grouping findings appear as heads-up lines above the questions", () => {
  wedding();
  render(<SeatingInterview />);
  expect(screen.getByText(/Heads up: 1 guest is in no group yet/)).toBeTruthy();
});

test("an answered brief goes straight to the seat card", () => {
  wedding({ answers: Object.fromEntries(QUESTIONS.map((q) => [q.id, q.choices.at(-1)!.id])) });
  render(<SeatingInterview />);
  expect(screen.queryByText(/Heads up/)).toBeNull();
  expect(screen.queryByRole("button", { name: "With their parents" })).toBeNull();
});

test("keeps two guests apart through Seating's rules, and refuses the same pair twice", async () => {
  wedding();
  render(<SeatingInterview />);
  const keep = async () => {
    fireEvent.change(screen.getByLabelText("First guest"), { target: { value: "a" } });
    fireEvent.change(screen.getByLabelText("Second guest"), { target: { value: "b" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Keep apart" })));
  };
  await keep();
  expect((useKnotworkStore.getState().raw["seating"] as { constraints: unknown[] }).constraints).toMatchObject([{ kind: "apart", guestIds: ["a", "b"] }]);
  await keep();
  expect(screen.getByRole("alert").textContent).toMatch(/already a rule/);
});

test("says nothing needs to move, and keeps the answers in reach, when the plan already fits them", () => {
  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.id, "skip"]));
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", assignedTableId: "t1" }, b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed", assignedTableId: "t1" } },
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 4, assignedGuestIds: ["a", "b"] } } },
    seatingBrief: { answers },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<SeatingInterview />);
  expect(screen.getByText(/nothing needs to move/)).toBeTruthy();
  expect(screen.getByText(/Seating answers/)).toBeTruthy();
});
