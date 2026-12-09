import { describe, expect, it } from "vitest";
import { newGuest, newTable } from "@/lib/model/factories";
import { planOf } from "./fixtures";
import { solve } from "./solve";
import { whyAt } from "./why";
import type { Constraint } from "@/lib/model/types";

const g = (id: string, over = {}) => newGuest({ id, rsvpStatus: "confirmed", ...over });
const plan = (guests: ReturnType<typeof g>[], constraints: Constraint[] = []) =>
  planOf(guests, [newTable({ id: "t1", label: "T1", capacity: 9 })], { constraints });

describe("why a guest sits where they do", () => {
  it("says the partner first", () => {
    const p = plan([g("a", { plusOneOf: "b", familyId: "f" }), g("b", { familyId: "f" })]);
    expect(whyAt(p, "a", ["b"], {})).toBe("with the guest they're coming with");
    expect(whyAt(p, "b", ["a"], {})).toBe("with their plus-one");
  });

  it("says a pair the couple want together", () => {
    const p = plan([g("a"), g("b")], [{ id: "c", kind: "together", guestIds: ["a", "b"], note: "" }]);
    expect(whyAt(p, "a", ["b"], {})).toBe("with someone they should sit with");
  });

  it("counts family, then the named group", () => {
    const p = plan([g("a", { familyId: "f", groupId: "u" }), g("b", { familyId: "f" }), g("c", { familyId: "f" }), g("d", { groupId: "u" }), g("e", { groupId: "u" })]);
    expect(whyAt(p, "a", ["b", "c", "d"], {})).toBe("with 2 of their family");
    expect(whyAt(p, "d", ["a", "e"], { u: "Uni" })).toBe("with 2 from Uni");
    expect(whyAt(p, "d", ["a", "e"], {})).toBe("with 2 from their group");
  });

  it("says has room for a stranger, and mentions a kept-apart rule if there is one", () => {
    expect(whyAt(plan([g("a"), g("b")]), "a", ["b"], {})).toBe("has room");
    const apart = plan([g("a"), g("b"), g("c")], [{ id: "c", kind: "apart", guestIds: ["a", "c"], note: "" }]);
    expect(whyAt(apart, "a", ["b"], {})).toBe("has room, away from anyone to keep apart");
  });
});

describe("solve gives every placed guest a reason", () => {
  it("has a why for each guest in the assignment", () => {
    const p = plan([g("a", { plusOneOf: "b" }), g("b"), g("c")]);
    const result = solve({ ...p, frozen: {}, seed: 1 });
    expect(Object.keys(result.why).sort()).toEqual(Object.keys(result.assignment).sort());
  });
});
