import { emptyKnotwork } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { SIGNED_OFF, statusOf } from "./signoff";

const wedding = (table: object, block: object) => ({
  ...emptyKnotwork(),
  seating: { tables: { t1: { label: "Top table", assignedGuestIds: ["a", "b"], x: 0, ...table } } },
  timeline: { blocks: [{ id: "b1", label: "Ceremony", anchorMin: 840, durationMin: 30, location: "Barn", notes: "", lane: "main", ...block }] },
});

test("a yes stands through changes the couple would not call changes", () => {
  const agreed = wedding({}, {});
  const tidied = wedding({ x: 500, assignedGuestIds: ["b", "a"] }, { notes: "bring the rings" });
  expect(SIGNED_OFF.seating(tidied)).toBe(SIGNED_OFF.seating(agreed));
  expect(SIGNED_OFF.timeline(tidied)).toBe(SIGNED_OFF.timeline(agreed));
});

test("moving a guest, or a time, asks for their yes again", () => {
  const agreed = wedding({}, {});
  const changed = wedding({ assignedGuestIds: ["a"] }, { anchorMin: 870 });
  expect(SIGNED_OFF.seating(changed)).not.toBe(SIGNED_OFF.seating(agreed));
  expect(SIGNED_OFF.timeline(changed)).not.toBe(SIGNED_OFF.timeline(agreed));
});

test("swapping seats at a table with numbered seats asks again", () => {
  const seats = (assignedGuestIds: string[]) => SIGNED_OFF.seating(wedding({ seatMode: "seat", assignedGuestIds }, {}));
  expect(seats(["b", "a"])).not.toBe(seats(["a", "b"]));
});

test("asking again after a change waits for the new answer", () => {
  const signoff = { item: "seating" as const, askedAt: "2026-05-04T10:00:00Z", approvedAt: "2026-05-03T10:00:00Z", approvedBy: null, approvedOf: "older" };
  expect(statusOf(signoff, wedding({}, {}))).toBe("waiting");
  expect(statusOf({ ...signoff, askedAt: "2026-05-02T10:00:00Z" }, wedding({}, {}))).toBe("changed");
});
