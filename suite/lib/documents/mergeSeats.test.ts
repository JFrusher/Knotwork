import { expect, test } from "vitest";
import { emptyKnotwork } from "@jfrusher/knotwork";
import { addOneGuest, dropGuests, seatGuests, type GuestSlices } from "@/lib/guests/edit";
import { withPart } from "./parts";
import { checkCrossSlice } from "./crossSliceValidation";
import { fingerprintParts, mergeCloudDocument, settleSeats } from "./mergeCloudDocument";

// Seats are moved with the app's own commands: each writes the guest's record and the table's list.
const table = (id: string, seatMode = "table") => ({ id, label: id, capacity: 8, seatMode, assignedGuestIds: seatMode === "seat" ? [null, null] : [] });
const wedding = (slices: GuestSlices) => ({ ...(emptyKnotwork() as unknown as Record<string, unknown>), ...slices });
const start = (seatMode?: string) => {
  const empty = { guests: {}, seating: { tables: { t1: table("t1", seatMode), t2: table("t2", seatMode) } } };
  const slices = addOneGuest(addOneGuest(empty, { firstName: "G" }, null), { firstName: "H" }, null);
  const [g, h] = Object.keys(slices.guests) as [string, string];
  return { slices, g, h };
};
const tables = (raw: Record<string, unknown>) =>
  Object.values((raw["seating"] as { tables: Record<string, { assignedGuestIds: unknown[] }> }).tables).map((t) => t.assignedGuestIds);
const merge = (mine: GuestSlices, theirs: GuestSlices, base: GuestSlices) =>
  mergeCloudDocument(wedding(mine), wedding(theirs), fingerprintParts(wedding(base)), () => undefined);
/** Every question answered one way, then settled, as the store does. */
const answer = (result: ReturnType<typeof merge>, choice: "mine" | "theirs") =>
  settleSeats(choice === "mine" ? result.raw : result.conflicts.reduce((raw, { key, theirs }) => withPart(raw, key, theirs), result.raw));

test.each([
  ["mine", [["g"], []]],
  ["theirs", [[], ["g"]]],
] as const)("one guest seated at two tables sits where the answer (%s) says, once", (choice, expected) => {
  const { slices, g } = start();
  const raw = answer(merge(seatGuests(slices, [g], "t1"), seatGuests(slices, [g], "t2"), slices), choice);
  expect(checkCrossSlice(raw).errors).toEqual([]);
  expect(tables(raw)).toEqual(expected.map((ids) => ids.map(() => g)));
});

test.each(["mine", "theirs"] as const)("a guest one side seats and the other deletes leaves a wedding that saves (%s)", (choice) => {
  const { slices, g } = start();
  const raw = answer(merge(seatGuests(slices, [g], "t1"), dropGuests(slices, [g]), slices), choice);
  expect(checkCrossSlice(raw).errors).toEqual([]);
});

test.each(["table", "seat"])("two guests put at one table (%s places) both keep a seat", (seatMode) => {
  const { slices, g, h } = start(seatMode);
  const raw = answer(merge(seatGuests(slices, [g], "t1"), seatGuests(slices, [h], "t1"), slices), "mine");
  expect(checkCrossSlice(raw).errors).toEqual([]);
  expect(tables(raw)[0]!.filter(Boolean).sort()).toEqual([g, h].sort());
});

test.each([
  ["mine", "seats"],
  ["mine", "removes"],
  ["theirs", "seats"],
  ["theirs", "removes"],
] as const)("seating a guest while the other side removes every table leaves a wedding that saves (%s, mine %s)", (choice, role) => {
  const { slices, g } = start();
  const seated = seatGuests(slices, [g], "t1");
  const bare = { ...slices, seating: { tables: {} } } as GuestSlices;
  const [mine, theirs] = role === "seats" ? [seated, bare] : [bare, seated];
  const merged = merge(mine, theirs, slices);
  const raw = answer(merged, choice);
  expect(checkCrossSlice(raw).errors).toEqual([]);
});
