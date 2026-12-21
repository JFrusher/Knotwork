import { describe, expect, it } from "vitest";
import { tableTitle, type Company } from "./summary";

const g = (firstName: string, over: Record<string, unknown> = {}) => ({ firstName, lastName: "", ...over });
const company: Company = {
  guests: {
    a: g("Ann", { lastName: "Frusher", familyId: "f1", groupId: "fam" }),
    b: g("Bob", { lastName: "Frusher", familyId: "f1", groupId: "fam" }),
    c: g("Cy", { familyId: "f1", groupId: "fam" }),
    u1: g("Uma", { groupId: "uni" }),
    u2: g("Uli", { groupId: "uni" }),
    w1: g("Wes", { groupId: "work" }),
    w2: g("Wyn", { groupId: "work" }),
    f1: g("Flo", { groupId: "uni", subgroupId: "flat" }),
    f2: g("Fay", { groupId: "uni", subgroupId: "flat" }),
    n1: g("Nia"),
    n2: g("Noa"),
  },
  families: { f1: { name: "Frusher" }, f2: { name: "Cox family" } },
  subgroups: { flat: { name: "Flatmates" } },
  groups: { fam: { name: "Family" }, uni: { name: "Uni friends" }, work: { name: "Work" } },
};

describe("tableTitle", () => {
  it("names a household for a table that is mostly one family", () => {
    expect(tableTitle(["a", "b", "c"], company)).toBe("The Frushers");
    expect(tableTitle(["a", "b", "u1"], company)).toBe("The Frushers");
  });

  it("names a subgroup before the group it is in", () => {
    expect(tableTitle(["f1", "f2"], company)).toBe("Flatmates");
    expect(tableTitle(["f1", "f2", "u1", "u2"], company)).toBe("Uni friends");
  });

  it("names a group when most are in it, and two groups together", () => {
    expect(tableTitle(["u1", "u2"], company)).toBe("Uni friends");
    expect(tableTitle(["u1", "u2", "w1", "w2"], company)).toBe("Uni friends & Work");
  });

  it("names one guest by name, and falls back to a count", () => {
    expect(tableTitle(["u1"], company)).toBe("Uma");
    expect(tableTitle(["n1", "n2"], company)).toBe("2 guests");
    expect(tableTitle(["zz"], company)).toBe("");
  });

  it("makes a household of a surname however it is spelled", () => {
    const c = { ...company, families: { f1: { name: "Cox family" } } };
    expect(tableTitle(["a", "b"], c)).toBe("The Coxes");
    expect(tableTitle(["a", "b"], { ...company, families: { f1: { name: "The Smiths" } } })).toBe("The Smiths");
    expect(tableTitle(["a", "b"], { ...company, families: { f1: { name: "Jones" } } })).toBe("The Joneses");
  });

  it("never gives a blank title: a guest just added has no name yet", () => {
    expect(tableTitle(["x"], { ...company, guests: { x: g("") } })).toBe("1 guest");
  });
});
