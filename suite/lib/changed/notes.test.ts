// @vitest-environment jsdom
import { beforeEach, expect, test } from "vitest";
import { settleChangedNotes, useChangedNotes } from "./notes";

const ID = "guests-2026-12";
const state = (guests: number, over: object = {}) =>
  ({
    status: "ready",
    cloudStatus: "disabled",
    cloudUnstarted: false,
    raw: { guests: Object.fromEntries(Array.from({ length: guests }, (_, i) => [`g${i}`, { id: `g${i}`, name: `Guest ${i}` }])) },
    ...over,
  }) as never;

beforeEach(() => {
  localStorage.clear();
  useChangedNotes.setState({ due: [] });
});

test("someone with guests is told, until they close it", () => {
  settleChangedNotes(state(3));
  expect(useChangedNotes.getState().due).toEqual([ID]);
  useChangedNotes.getState().dismiss(ID);
  settleChangedNotes(state(3));
  expect(useChangedNotes.getState().due).toEqual([]);
});

test("someone new is never told, even once they have guests", () => {
  settleChangedNotes(state(0));
  settleChangedNotes(state(3));
  expect(useChangedNotes.getState().due).toEqual([]);
});

test.each([{ cloudStatus: "syncing" }, { cloudStatus: "error" }, { cloudStatus: "choosing" }, { cloudUnstarted: true }, { status: "error" }])(
  "nothing is decided while the wedding may be incomplete: %o",
  (over) => {
    settleChangedNotes(state(0, over));
    settleChangedNotes(state(3));
    expect(useChangedNotes.getState().due).toEqual([ID]);
  },
);

test("the example wedding decides nothing", () => {
  settleChangedNotes(state(0, { raw: { exampleWedding: true } }));
  settleChangedNotes(state(3));
  expect(useChangedNotes.getState().due).toEqual([ID]);
});
