import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { readCrew, readGuests } from "@/lib/model/slices";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useNudges, watchNudges } = await import("./useNudges");

const raw = {
  ...emptyKnotwork(),
  guests: { a: { id: "a", firstName: "Ann", lastName: "", rsvpStatus: "confirmed", assignedTableId: "t1", dietary: "vegan" } },
  seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 4, assignedGuestIds: ["a"] } } },
} as Record<string, unknown>;
const declineAnn = () => {
  const guests = useKnotworkStore.getState().raw.guests as Record<string, Record<string, unknown>>;
  useKnotworkStore.getState().setSlice("guests", { ...guests, a: { ...guests.a, rsvpStatus: "declined" } }, { label: "RSVP" });
};

let stop: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [], edits: 0 });
  useNudges.setState({ queue: [] });
  stop = watchNudges();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

test("an edit is news once the person pauses; undoing it and redoing it is not", () => {
  declineAnn();
  expect(useNudges.getState().queue).toEqual([]);
  vi.advanceTimersByTime(1500);
  expect(useNudges.getState().queue.map((n) => n.title)).toEqual(["Ann can't come"]);

  useNudges.setState({ queue: [] });
  useKnotworkStore.getState().undo();
  useKnotworkStore.getState().redo();
  vi.advanceTimersByTime(1500);
  expect(useNudges.getState().queue).toEqual([]);
});

test("Apply writes the answers and the tasks as one undo, and is not itself news", () => {
  declineAnn();
  vi.advanceTimersByTime(1500);
  const nudge = useNudges.getState().queue[0]!;
  const before = useKnotworkStore.getState().past.length;
  useNudges.getState().apply(nudge, { tasks: nudge.tasks, yes: nudge.questions });
  vi.advanceTimersByTime(1500);

  const { doc, past } = useKnotworkStore.getState();
  expect(readGuests(doc).a!.assignedTableId).toBeNull();
  expect(readCrew(doc).jobs.map((j) => j.label)).toEqual(["Tell the caterer Ann is no longer coming"]);
  expect(past.length).toBe(before + 1);
  expect(useNudges.getState().queue).toEqual([]);

  useKnotworkStore.getState().undo();
  expect(readGuests(useKnotworkStore.getState().doc).a!.assignedTableId).toBe("t1");
  expect(readCrew(useKnotworkStore.getState().doc).jobs).toEqual([]);
});
