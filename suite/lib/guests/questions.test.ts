// @vitest-environment node
import { expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { householdQuestion, seatingQuestion } from "./questions";

const guest = (id: string, lastName: string, more: object = {}) => ({ id, firstName: id, lastName, ...more });

it("asks about a shared surname, once, leaving out plus-ones and people already in a household", () => {
  const doc = migrate({ guests: { a: guest("a", "Byron"), b: guest("b", "byron"), c: guest("c", "Byron", { familyId: "f" }), d: guest("d", "Byron", { plusOneOf: "a" }) } });
  expect(householdQuestion(doc, new Set())).toMatchObject({ surname: "Byron", ids: ["a", "b"] });
  expect(householdQuestion(doc, new Set(["household:byron"]))).toBeNull();
});

it("asks who sits together until there is a group, then who is closest only when one is too big for a table", () => {
  const guests = { a: guest("a", "A", { groupId: "g" }), b: guest("b", "B", { groupId: "g" }), c: guest("c", "C", { groupId: "g" }) };
  expect(seatingQuestion(migrate({ guests }), new Set())).toMatchObject({ kind: "group" });
  const room = (capacity: number) => migrate({ guests, seating: { groups: { g: { id: "g", name: "Work" } }, tables: { t: { id: "t", capacity } } } });
  expect(seatingQuestion(room(2), new Set())).toMatchObject({ kind: "subgroup", group: "Work", seats: 2 });
  expect(seatingQuestion(room(8), new Set())).toBeNull();
});

it("leaves guests who have declined out of the seating questions", () => {
  const guests = { a: guest("a", "A", { groupId: "g" }), b: guest("b", "B", { groupId: "g" }), c: guest("c", "C", { groupId: "g", rsvpStatus: "declined" }) };
  const doc = migrate({ guests, seating: { groups: { g: { id: "g", name: "Work" } }, tables: { t: { id: "t", capacity: 2 } } } });
  expect(seatingQuestion(doc, new Set())).toBeNull();
});
