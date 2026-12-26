import { describe, expect, it } from "vitest";
import { HIDDEN, hide, restore } from "./contacts";

const stored = {
  g1: { id: "g1", first: "Ana", email: "ana@example.com", notes: "ring 07700 900123 after six" },
  g2: { id: "g2", first: "Sam", email: "sam@example.com", notes: "vegan" },
};
const teams = [
  { id: "t1", name: "Florist", phone: "07700 900455" },
  { id: "t2", name: "Band", phone: "07700 900272" },
];

describe("contacts through the connector", () => {
  it("hides contact fields and text holding contact details", () => {
    expect(hide(stored)).toEqual({
      g1: { id: "g1", first: "Ana", notes: HIDDEN },
      g2: { id: "g2", first: "Sam", notes: "vegan" },
    });
  });

  it("puts them back after an edit, matched by id even when reordered", () => {
    const edited = hide(stored) as Record<string, Record<string, unknown>>;
    edited["g2"]!["notes"] = "vegan, no nuts";
    expect(restore(edited, stored)).toEqual({ ...stored, g2: { ...stored.g2, notes: "vegan, no nuts" } });
    const shown = (hide(teams) as unknown[]).reverse();
    expect(restore(shown, teams)).toEqual([teams[1], teams[0]]);
  });

  it("never takes a contact detail from the edit", () => {
    expect(restore({ id: "g3", first: "New", email: "x@example.com" }, undefined)).toEqual({ id: "g3", first: "New" });
    expect(restore({ id: "g1", email: "wrong@example.com" }, stored.g1)).toEqual({ id: "g1", email: "ana@example.com" });
    expect(restore(HIDDEN, "no number here")).toBe("");
  });
});

it("never shows a postal address, and keeps it through an edit", () => {
  const stored = { guests: { g1: { id: "g1", firstName: "Ana", postalAddress: "14 Mill Lane\nLudlow SY8 1AA" } } };
  const shown = hide(stored);
  expect(JSON.stringify(shown)).not.toContain("Mill Lane");
  expect(restore(shown, stored)).toEqual(stored);
});
