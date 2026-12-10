import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }), usePathname: () => "/seating" }));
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
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  expect(screen.getByRole("alert").textContent).toMatch(/at least one guest/);
  expect(stored().answers["topTable"]).toBeUndefined();
});

test("grouping findings appear as heads-up lines above the questions", () => {
  wedding();
  render(<SeatingInterview />);
  expect(screen.getByText(/Suggestion: Bea isn.t in a group yet/)).toBeTruthy();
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

test("says nothing needs to move, and keeps the answers in reach, when the plan already fits them", async () => {
  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.id, "skip"]));
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", assignedTableId: "t1" }, b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed", assignedTableId: "t1" } },
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 4, assignedGuestIds: ["a", "b"] } } },
    seatingBrief: { answers },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<SeatingInterview />);
  // A beat of thinking comes first.
  expect(screen.getByRole("status")).toBeTruthy();
  expect(await screen.findByText(/nothing needs to move/, {}, { timeout: 6000 })).toBeTruthy();
  expect(screen.getByText(/Seating answers/)).toBeTruthy();
}, 10000);

test("a zone question asks for the area first, then who, and saves the rule", async () => {
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" }, b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed" } },
    seating: {
      tables: { t1: { id: "t1", label: "Table 1", capacity: 4 } },
      zones: { z1: { id: "z1", label: "Dance floor", shape: "rect", x: 0, y: 0, width: 100, height: 100, colour: "" } },
    },
    seatingBrief: { answers: { kids: "either", sides: "mix", emphasis: "even-tables", topTable: "no" } },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<SeatingInterview />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, let me pick" })));
  // The area comes first: no guests to pick until there is one.
  expect(screen.getByRole("button", { name: "Draw a new area" })).toBeTruthy();
  expect(screen.queryByLabelText("Which guests")).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Dance floor" })));
  expect(screen.getByText("Who should sit near Dance floor?")).toBeTruthy();
  await act(async () => fireEvent.change(screen.getByLabelText("Search guests"), { target: { value: "ann" } }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ann" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  expect(stored().rules).toContainEqual({ kind: "nearZone", zoneId: "z1", guestIds: ["a"], by: "access" });
});

test("with no tables on the floor plan, says so instead of claiming the seating fits", async () => {
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" } },
    seatingBrief: { answers: Object.fromEntries(QUESTIONS.map((q) => [q.id, "skip"])) },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<SeatingInterview />);
  expect(await screen.findByText(/no tables on the floor plan yet/, {}, { timeout: 6000 })).toBeTruthy();
}, 10000);

test("going Back from drawing an area hands the floor plan its pointer back", async () => {
  const { useStore: seatingStore } = await import("@/apps/seating/store/useStore");
  seatingStore.getState().setActiveTool("select");
  const raw = {
    ...emptyKnotwork(),
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed" } },
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 4 } } },
    seatingBrief: { answers: { kids: "either", sides: "mix", emphasis: "even-tables", topTable: "no" } },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<SeatingInterview />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, let me pick" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Draw a new area" })));
  expect(seatingStore.getState().activeTool).toBe("zone");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Back" })));
  expect(seatingStore.getState().activeTool).toBe("select");
});

test("many big groups and old subgroups are each said once, as suggestions", () => {
  const guests = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`g${i}`, { id: `g${i}`, firstName: `G${i}`, rsvpStatus: "confirmed", groupId: i < 5 ? "uni" : "crook" }]));
  const raw = {
    ...emptyKnotwork(),
    guests,
    seating: {
      groups: { uni: { id: "uni", name: "Uni" }, crook: { id: "crook", name: "Crook" } },
      subgroups: { s1: { id: "s1", name: "Old", parentGroupId: "gone1" }, s2: { id: "s2", name: "Older", parentGroupId: "gone2" } },
      tables: { t1: { id: "t1", label: "Table 1", capacity: 2 } },
    },
  };
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<SeatingInterview />);
  expect(screen.getByText("Suggestion: Uni (5) and Crook (4) are bigger than your largest table (2 seats), so I'll spread them across neighbouring tables.")).toBeTruthy();
  expect(screen.getByText("Suggestion: 2 old subgroups belong to groups that have been deleted. You can tidy them up in Groups.")).toBeTruthy();
});

test("the top table is picked by searching, shown as chips, and saved", async () => {
  wedding({ answers: { kids: "either", sides: "mix", emphasis: "even-tables" } });
  render(<SeatingInterview />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes, let me pick" })));
  await act(async () => fireEvent.change(screen.getByLabelText("Search guests"), { target: { value: "ann" } }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ann" })));
  expect(screen.getByRole("button", { name: "Remove Ann" })).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  expect(stored().rules).toEqual([{ kind: "topTable", guestIds: ["a"], by: "topTable" }]);
});
