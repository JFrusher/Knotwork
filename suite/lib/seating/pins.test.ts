import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { followMoves, livePins, pinGuests, stalePins, unpinGuests } from "./pins";

const guest = (id: string, over: Record<string, unknown> = {}) => [id, { id, firstName: id.toUpperCase(), rsvpStatus: "confirmed", ...over }] as const;
const wedding = (over: Record<string, unknown> = {}) =>
  migrate({
    ...emptyKnotwork(),
    guests: Object.fromEntries([guest("a"), guest("b"), guest("c"), guest("d", { rsvpStatus: "declined" })]),
    seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 2 }, t2: { id: "t2", label: "Table 2", capacity: 4 } } },
    ...over,
  });

describe("pinning", () => {
  it("records a pin", () => {
    const result = pinGuests(wedding(), ["a"], "t1");
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.brief.pins).toEqual({ a: "t1" });
  });

  it("moves a guest's pin when they are pinned again elsewhere", () => {
    const d = wedding({ seatingBrief: { pins: { a: "t1" } } });
    const result = pinGuests(d, ["a"], "t2");
    expect(result.ok && result.brief.pins).toEqual({ a: "t2" });
  });

  it("refuses a group that does not fit, saying how many seats there are", () => {
    const result = pinGuests(wedding(), ["a", "b", "c"], "t1");
    expect(result).toEqual({ ok: false, reason: "Table 1 has 2 seats, and 3 would be pinned to it." });
  });

  it("counts pins already there against the seats", () => {
    const d = wedding({ seatingBrief: { pins: { a: "t1", b: "t1" } } });
    expect(pinGuests(d, ["c"], "t1")).toEqual({ ok: false, reason: "Table 1 has 2 seats, and 3 would be pinned to it." });
  });

  it("refuses two guests who must be kept apart", () => {
    const d = wedding({ seating: { tables: { t2: { id: "t2", label: "Table 2", capacity: 4 } }, constraints: [{ id: "x", kind: "apart", guestIds: ["a", "b"], note: "" }] } });
    expect(pinGuests(d, ["a", "b"], "t2")).toEqual({ ok: false, reason: "A and B must be kept apart, so they cannot both be pinned to Table 2." });
  });

  it("refuses an unknown table, an unknown guest and a guest who declined", () => {
    expect(pinGuests(wedding(), ["a"], "nope")).toEqual({ ok: false, reason: "There is no such table." });
    expect(pinGuests(wedding(), ["zz"], "t2")).toEqual({ ok: false, reason: "There is no such guest." });
    expect(pinGuests(wedding(), ["d"], "t2")).toEqual({ ok: false, reason: "D has declined, so there is nothing to pin." });
  });

  it("unpins only the named guests", () => {
    const d = wedding({ seatingBrief: { pins: { a: "t1", b: "t2" } } });
    expect(unpinGuests(d, ["a"]).pins).toEqual({ b: "t2" });
  });
});

describe("stale pins", () => {
  const d = wedding({ seatingBrief: { pins: { a: "t1", d: "t2", zz: "t2", b: "gone" } } });

  it("reports pins to a guest who declined or is gone, or to a table that is gone", () => {
    expect(stalePins(d)).toEqual([
      { guestId: "b", why: "no such table" },
      { guestId: "d", why: "declined" },
      { guestId: "zz", why: "no such guest" },
    ]);
  });

  it("leaves them out of the live pins", () => {
    expect(livePins(d)).toEqual({ a: "t1" });
  });
});

describe("followMoves", () => {
  const at = (id: string | null) => ({ assignedTableId: id });

  it("takes a pin to where a guest was moved", () => {
    expect(followMoves({ pins: { a: "t1" } }, { a: at("t1") }, { a: at("t2") })).toEqual({ a: "t2" });
  });

  it("leaves a pin set apart from where the guest sits while they have not moved", () => {
    expect(followMoves({ pins: { a: "t2" } }, { a: at("t1") }, { a: at("t1") })).toBeNull();
  });

  it("keeps the pin when the guest is taken off their table, and drops it when they are gone", () => {
    expect(followMoves({ pins: { a: "t1", b: "t1" } }, { a: at("t1"), b: at("t1") }, { a: at(null) })).toEqual({ a: "t1" });
  });
});

describe("pinning beside live pins", () => {
  it("ignores a declined guest's stale pin when counting seats", () => {
    const d = wedding({ seatingBrief: { pins: { d: "t1", a: "t1" } } });
    expect(pinGuests(d, ["b"], "t1")).toMatchObject({ ok: true });
  });
});
