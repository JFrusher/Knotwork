import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { migrate } from "@jfrusher/knotwork";
import { assistantContext } from "./context";
import { readCrew, readGuests, readSeating, readTimeline } from "@/lib/model/slices";
import { aboutOf, aboutQuestion, pointedAt } from "./point";

const raw = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8"));
const doc = migrate(raw);
const context = assistantContext(doc, raw, "2026-12-03", "14:20");

describe("pointing at something", () => {
  it("reads the mark in the page", () => {
    expect(pointedAt("table:t_1")).toEqual({ kind: "table", id: "t_1" });
    expect(pointedAt("chair:t_1")).toBeNull();
    expect(pointedAt(null)).toBeNull();
  });

  it("sends a guest as their code, never their name", () => {
    const helen = Object.values(readGuests(doc)).find((g) => g.firstName === "Helen" && g.lastName === "Morgan")!;
    const about = aboutOf(doc, context, { kind: "guest", id: helen.id })!;
    expect(about.shown).toBe("Helen Morgan");
    expect(aboutQuestion(about, "Who should they sit with?")).toMatch(/^About G\d+: Who should they sit with\?$/);
  });

  it("sends a table, a task, a job and a part of the day by label, names in them as codes", () => {
    const table = Object.values(readSeating(doc).tables).find((t) => t.label === "Table 3")!;
    expect(aboutOf(doc, context, { kind: "table", id: table.id })).toEqual({ kind: "table", shown: "Table 3", sent: "Table 3" });
    const jobs = readCrew(doc).jobs;
    const task = jobs.find((j) => j.blockId === null)!;
    expect(aboutOf(doc, context, { kind: "job", id: task.id })!.kind).toBe("task");
    expect(aboutOf(doc, context, { kind: "job", id: jobs.find((j) => j.blockId !== null)!.id })!.sent).toMatch(/^the job ".+" on the day$/);
    const call = readTimeline(doc).blocks.find((b) => b.label === "Call to dinner")!;
    expect(aboutOf(doc, context, { kind: "block", id: call.id })!.sent).toBe('"Call to dinner" at 16:45 on the day');
  });

  it("knows nothing of what is not there", () => {
    expect(aboutOf(doc, context, { kind: "table", id: "gone" })).toBeNull();
  });
});
