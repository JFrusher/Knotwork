import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { readCrew, readGuests, readSeating, readTimeline } from "@/lib/model/slices";
import { toTemplate } from "./template";

const raw = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")) as Record<string, unknown>;
const before = migrate(raw);
const after = toTemplate(raw);
const text = JSON.stringify(after);

describe("toTemplate", () => {
  it("takes every person out", () => {
    expect(Object.keys(readGuests(after))).toEqual([]);
    for (const guest of Object.values(readGuests(before))) expect(text).not.toContain(`${guest.firstName} ${guest.lastName}`);
    for (const person of readCrew(before).people) expect(text).not.toContain(person.name);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    expect(readCrew(after).teams.every((team) => !team.phone && team.cost === null)).toBe(true);
    expect(Object.values(readSeating(after).tables).every((table) => table.assignedGuestIds.every((id) => id === null))).toBe(true);
  });

  it("takes the website's words out", () => {
    const site = { look: "script", sections: { story: { on: true, text: "We met in a queue." } } };
    expect(toTemplate({ ...raw, site }).site).toEqual({});
  });

  it("keeps the plan", () => {
    expect(readTimeline(after).blocks.length).toBe(readTimeline(before).blocks.length);
    expect(Object.keys(readSeating(after).tables)).toEqual(Object.keys(readSeating(before).tables));
    expect(readCrew(after).jobs.length).toBe(readCrew(before).jobs.length);
  });
});
