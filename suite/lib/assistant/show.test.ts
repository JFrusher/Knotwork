import { expect, it } from "vitest";
import { showsIn } from "./show";

it("reads what to show from her words, two at most", () => {
  expect(showsIn("Table 3 is full.\n[[show:table:Table 3]]\n[[show:day]][[show:money]]")).toEqual([{ kind: "table", label: "Table 3" }, { kind: "day" }]);
  expect(showsIn("[[show:guests]] [[action:seat-unseated]]")).toEqual([]);
});

it("reads a helper, a box, a dietary need and the ceremony", () => {
  expect(showsIn("[[show:helper:P1]] [[show:box:3]]")).toEqual([{ kind: "helper", code: "P1" }, { kind: "box", number: 3 }]);
  expect(showsIn("[[show:diet:gluten-free]] [[show:ceremony]]")).toEqual([{ kind: "diet", key: "gluten-free" }, { kind: "ceremony" }]);
  expect(showsIn("[[show:helper:S1]] [[show:box:three]] [[show:diet:Vegan]]")).toEqual([]);
});

it("reads a guest's seat and a supplier's card by code, and nothing else after seat or supplier", () => {
  expect(showsIn("[[show:seat:G12]] [[show:supplier:S2]]")).toEqual([{ kind: "seat", code: "G12" }, { kind: "supplier", code: "S2" }]);
  expect(showsIn("[[show:seat:Table 3]] [[show:supplier:G1]]")).toEqual([]);
});

it("reads the tags for tasks, replies, a household, a job, the photos and a walk round a page", () => {
  expect(showsIn("[[show:tasks]] [[show:waiting]]")).toEqual([{ kind: "tasks" }, { kind: "waiting" }]);
  expect(showsIn("[[show:household:G3]] [[show:job:J2]]")).toEqual([{ kind: "household", code: "G3" }, { kind: "job", code: "J2" }]);
  expect(showsIn("[[show:photos]] [[show:guide:seating]]")).toEqual([{ kind: "photos" }, { kind: "guide", id: "seating" }]);
  expect(showsIn("[[show:guide:nowhere]]")).toEqual([]);
});
