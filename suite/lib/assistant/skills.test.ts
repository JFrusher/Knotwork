import { expect, it } from "vitest";
import { BINDER_SKILL, focus, rows, SKILL_IDS, SKILLS, type Wedding } from "./skills";
import { routerPrompt } from "./prompt";

it("keeps the Binder's skill out of what the router and the picker can choose, and read-only", () => {
  expect(SKILL_IDS).not.toContain(BINDER_SKILL);
  expect(routerPrompt(false, false)).not.toContain(`- ${BINDER_SKILL}:`);
  expect(SKILLS[BINDER_SKILL].readOnly).toBe(true);
});

it("sends the Binder's skill no offers and only the guest columns it can use", () => {
  const wedding = {
    actions: [{ id: "a" }],
    guests: { columns: ["code", "dietary", "table", "plusOneOf"], rows: [["G1", "vegan", "Table 1", null]] },
  } as unknown as Wedding;
  const sent = focus(wedding, BINDER_SKILL);
  expect(sent).not.toHaveProperty("actions");
  expect(sent.guests).toEqual({ columns: ["code", "dietary", "table"], rows: [["G1", "vegan", "Table 1"]] });
});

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
    day: [{ time: "13:00–13:30", what: "Guests arrive", where: "Lawn", jobs: [{ code: "J1", job: "Ushers", who: ["P1", "P2"], links: "with Box 1" }] }],
    money: { left: 10 },
  } as unknown as Wedding;
  expect(focus(wedding, "day")).toEqual({
    date: "2028-06-01",
    day: { columns: ["time", "what", "where", "jobs"], rows: [["13:00–13:30", "Guests arrive", "Lawn", "J1 Ushers: P1 P2 (with Box 1)"]] },
  });
});

it("shows the boxes and helpers to the skills a 'who should bring Box 1?' can land on", () => {
  const wedding = { helpers: ["P1"], boxes: [{ number: 1, name: "", where: null, bringers: [] }] } as unknown as Wedding;
  for (const skill of ["talk", "do", "day"] as const) expect(focus(wedding, skill)).toMatchObject({ helpers: ["P1"], boxes: wedding.boxes });
  expect(focus(wedding, "guests")).toEqual({});
});
