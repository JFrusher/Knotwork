// @vitest-environment node
import { expect, it } from "vitest";
import { placeOf, placesIn } from "./places";

const room = {
  groups: { gr: { id: "gr", name: "Uni" } },
  subgroups: { sg: { id: "sg", name: "Flatmates", parentGroupId: "gr" }, lost: { id: "lost", name: "Left over", parentGroupId: "gone" } },
  families: { f1: { id: "f1", name: "Byron", parentGroupId: "gr", parentSubgroupId: "sg" }, f2: { id: "f2", name: "Hopper" } },
};
const places = placesIn(room);

it("names each place with what it sits in, and leaves out a subgroup whose group is gone", () => {
  expect(places.map((p) => p.path)).toEqual(["Hopper", "Uni", "Uni › Flatmates", "Uni › Flatmates › Byron"]);
});

it("finds the closest place a guest is in", () => {
  expect(placeOf({ groupId: "gr", subgroupId: "sg", familyId: "f1" }, places)).toBe("f1");
  expect(placeOf({ groupId: "gr", subgroupId: "lost", familyId: null }, places)).toBe("gr");
  expect(placeOf({ groupId: null, subgroupId: null, familyId: null }, places)).toBe("");
});
