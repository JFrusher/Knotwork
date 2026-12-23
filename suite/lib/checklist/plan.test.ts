// @vitest-environment node
import { expect, it } from "vitest";
import type { Crew } from "@/lib/model/types";
import { planNext, plannedTask } from "./plan";

const empty: Crew = { teams: [], people: [], jobs: [], budget: null, errandsDone: [], plan: [] };
const item = { id: "unseated", message: "3 guests have no seat." };

it("keeps the next step as one task with who and when", () => {
  const first = planNext(empty, item, "Sam", "2027-01-10");
  const crew = planNext(first, item, first.people[0]!.id, "2027-02-01");
  expect(crew.jobs).toHaveLength(1);
  expect(crew.people.map((p) => p.name)).toEqual(["Sam"]);
  expect(plannedTask(crew, "unseated")).toMatchObject({ label: item.message, dueOn: "2027-02-01", blockId: null, personIds: [crew.people[0]!.id] });
});

it("names nobody when it is the couple's own", () => {
  const crew = planNext(empty, item, "", "2027-01-10");
  expect(crew.people).toEqual([]);
  expect(plannedTask(crew, "unseated")?.personIds).toEqual([]);
});
