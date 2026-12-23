// @vitest-environment node
import { expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { namedBy, nestPlaces, placeOf, placesIn } from "./places";

const room = {
  groups: { gr: { id: "gr", name: "Uni" } },
  subgroups: { sg: { id: "sg", name: "Flatmates", parentGroupId: "gr" }, lost: { id: "lost", name: "Left over", parentGroupId: "gone" } },
  families: { f1: { id: "f1", name: "Byron", parentGroupId: "gr", parentSubgroupId: "sg" }, f2: { id: "f2", name: "Hopper" } },
};
const inByron = { g: { firstName: "Ada", knownAs: "", groupId: "gr", subgroupId: "sg", familyId: "f1" } };
const places = placesIn(room, inByron);

it("names each place with what it sits in, and leaves out a subgroup whose group is gone", () => {
  expect(places.map((p) => p.path)).toEqual(["Hopper", "Uni", "Uni › Flatmates", "Uni › Flatmates › Byron"]);
});

it("finds the closest place a guest is in", () => {
  expect(placeOf({ groupId: "gr", subgroupId: "sg", familyId: "f1" }, places)).toBe("f1");
  expect(placeOf({ groupId: "gr", subgroupId: "lost", familyId: null }, places)).toBe("gr");
  expect(placeOf({ groupId: null, subgroupId: null, familyId: null }, places)).toBe("");
});

it("nests every place once, a household all in one group standing in it", () => {
  const stray = { ...room, families: { ...room.families, f3: { id: "f3", name: "Turing", parentGroupId: "gr", parentSubgroupId: "lost" } } };
  const tree = nestPlaces(placesIn(stray, { ...inByron, t: { ...inByron.g, subgroupId: "lost", familyId: "f3" } }));
  expect(tree.map((p) => [p.name, p.within.map((q) => [q.name, q.within.map((f) => f.name)])])).toEqual([
    ["Uni", [["Flatmates", ["Byron"]], ["Turing", []]]],
    ["Hopper", []],
  ]);
});

it("says which parts of the wedding still pick people by a place that is going", () => {
  const doc = migrate({ rsvp: { questions: [{ id: "q", for: { kind: "subgroup", id: "sg" } }] }, cast: { groups: { family: { members: [{ ref: "gr" }] } } } });
  expect(namedBy(doc, [{ id: "gr" }, { id: "sg" }])).toEqual(["Your reply links or their questions", "Your group shots"]);
  expect(namedBy(doc, [{ id: "g" }])).toEqual([]);
});

it("tells two places of one name apart by who is in them", () => {
  const two = { groups: {}, subgroups: {}, families: { a: { id: "a", name: "Smith" }, b: { id: "b", name: "Smith" } } };
  const person = (firstName: string, familyId: string) => ({ firstName, knownAs: "", groupId: null, subgroupId: null, familyId });
  const named = placesIn(two, { 1: person("Ann", "a"), 2: person("Bob", "a"), 3: person("Cy", "a"), 4: person("Di", "b") });
  expect(named.map((p) => p.path)).toEqual(["Smith (Ann, Bob +1)", "Smith (Di)"]);
});

it("tells two households of one name apart though they sit in different groups", () => {
  const two = { groups: { w: { id: "w", name: "Work" }, u: { id: "u", name: "Uni" } }, subgroups: {}, families: { a: { id: "a", name: "Smith" }, b: { id: "b", name: "Smith" } } };
  const person = (firstName: string, familyId: string, groupId: string) => ({ firstName, knownAs: "", groupId, subgroupId: null, familyId });
  const named = placesIn(two, { 1: person("Ann", "a", "w"), 2: person("Bob", "b", "u") }).filter((p) => p.kind === "family");
  expect(named.map((p) => p.called).sort()).toEqual(["Smith (Ann)", "Smith (Bob)"]);
});
