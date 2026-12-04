import { expect, it } from "vitest";
import { focus, rows, type Wedding } from "./skills";

it("packs a list as a table and leaves out a column empty in every row", () => {
  expect(rows(["code", "table", "plusOneOf"], [["G1", "Table 1", null], ["G2", "", null]])).toEqual({
    columns: ["code", "table"],
    rows: [["G1", "Table 1"], ["G2", ""]],
  });
});

it("gives a skill only its part, with the time left for the question", () => {
  const wedding = {
    date: "2028-06-01",
    now: { date: "2026-12-03", time: "14:20" },
    day: [{ time: "13:00–13:30", what: "Guests arrive", where: "Lawn", jobs: [{ job: "Ushers", who: ["P1", "P2"] }] }],
    money: { left: 10 },
  } as unknown as Wedding;
  expect(focus(wedding, "day")).toEqual({
    date: "2028-06-01",
    day: { columns: ["time", "what", "where", "jobs"], rows: [["13:00–13:30", "Guests arrive", "Lawn", "Ushers: P1 P2"]] },
  });
});
