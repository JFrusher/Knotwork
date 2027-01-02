// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
vi.mock("next/link", () => ({ default: ({ children }: { children: unknown }) => children }));

const { emptyKnotwork, migrate } = await import("@jfrusher/knotwork");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { default: sampleDay } = await import("../../fixtures/sample-day.day.json");
const { sampleDoc } = await import("../../core/model/defaults");
const { crewSlice } = await import("../../state/sliceBridge");
const { useStore } = await import("../../state/store");
const { readCrew } = await import("@/lib/model/slices");
const { Board } = await import("./Board");

afterEach(cleanup);

test("adding a job keeps the rows already on the board instead of rebuilding them", () => {
  const raw = { ...emptyKnotwork(), crew: crewSlice(sampleDoc()), day: sampleDay } as Record<string, unknown>;
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<Board />);

  const row = screen.getAllByRole("listitem")[0];
  const before = screen.getAllByRole("listitem").length;
  act(() => {
    useStore.getState().addJob(sampleDoc().jobs.find((job) => job.blockId)?.blockId ?? "");
  });
  expect(screen.getAllByRole("listitem")).toHaveLength(before + 1);
  expect(row?.isConnected).toBe(true);
});

test("offers a job to set the tables, once, with how they are laid", () => {
  const thing = { id: "p", kind: "plate", name: "Plate", x: 0, y: 0, width: 25, height: 25, turn: 0, colour: "", brings: "venue", note: "" };
  const raw = {
    ...emptyKnotwork(),
    crew: crewSlice(sampleDoc()),
    day: sampleDay,
    tools: { shown: ["delegation", "seating", "tables"] },
    seating: { tables: { t1: { id: "t1", label: "Table 1", type: "round", capacity: 8, x: 0, y: 0, rotation: 0, assignedGuestIds: [] } } },
    tableSetups: { setups: [{ id: "s1", name: "Simple", place: [thing], middle: [], tableIds: ["t1"] }] },
  } as Record<string, unknown>;
  useKnotworkStore.setState({ status: "ready", raw, doc: migrate(raw), past: [], future: [] });
  render(<Board />);

  act(() => screen.getByRole("button", { name: "Add “Set the tables”" }).click());

  const job = readCrew(useKnotworkStore.getState().doc).jobs.at(-1)!;
  expect(job).toMatchObject({ label: "Set the tables", links: { with: [{ kind: "setup", ref: "s1" }] } });
  expect(job.blockId).not.toBeNull();
  expect(screen.queryByRole("button", { name: "Add “Set the tables”" })).toBeNull();
  expect(document.activeElement?.textContent).toContain("Set the tables");

  // The setup it pointed at is replaced by another: the offer comes back.
  act(() => {
    const next = { ...raw, crew: useKnotworkStore.getState().raw!.crew, tableSetups: { setups: [{ id: "s2", name: "New", place: [thing], middle: [], tableIds: ["t1"] }] } };
    useKnotworkStore.setState({ raw: next, doc: migrate(next) });
  });
  expect(screen.queryByRole("button", { name: "Add “Set the tables”" })).not.toBeNull();
});

// A signed-in wedding arrives after the first paint, so the board meets "no day" and then the day.
test("keeps working when the day arrives after the board is drawn", () => {
  const bare = { ...emptyKnotwork(), crew: crewSlice(sampleDoc()) } as Record<string, unknown>;
  useKnotworkStore.setState({ status: "ready", raw: bare, doc: migrate(bare), past: [], future: [] });
  render(<Board />);
  act(() => {
    const raw = { ...bare, day: sampleDay } as Record<string, unknown>;
    useKnotworkStore.setState({ raw, doc: migrate(raw) });
  });
  expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
});
