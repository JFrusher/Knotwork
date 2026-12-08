import type { Knotwork, SliceName } from "@jfrusher/knotwork";
import type { ToolId } from "@/lib/tools";
import { addMoments } from "@/lib/assistant/makers";
import { newId } from "@/lib/model/ids";
import { newTable } from "@/lib/model/factories";
import { readCrew, readSeating, readShots, readTimeline } from "@/lib/model/slices";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import { changeBudget, changePlan } from "@/lib/money/edit";
import { usualPlan } from "@/lib/money/plan";

/**
 * The calculator pages are the real tools. A starter is the one question that
 * fills an empty part of the wedding in a go — a ceremony time becomes a whole
 * Timeline — and it is asked only while that part is empty.
 */
export type Calculator = "budget" | "tables" | "timeline" | "photos" | "drinks";

export const CALCULATOR_TOOL: Record<Calculator, ToolId> = {
  budget: "money",
  tables: "seating",
  timeline: "timeline",
  photos: "group-shots",
  drinks: "bar",
};

type Raw = Record<string, unknown>;
type Slices = Array<[SliceName, unknown]>;
const record = (value: unknown): Raw => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Raw) : {});

/** Whether the part of the wedding this calculator fills is still empty; drinks has no starter, the Bar asks for itself. */
export function wantsStarter(calculator: Calculator, doc: Knotwork): boolean {
  switch (calculator) {
    case "budget": {
      const crew = readCrew(doc);
      return crew.budget === null && crew.plan.length === 0;
    }
    case "tables":
      return Object.keys(readSeating(doc).tables).length === 0;
    case "timeline":
      return readTimeline(doc).blocks.length === 0;
    case "photos":
      return readShots(doc).sections.every((section) => section.shots.length === 0);
    case "drinks":
      return false;
  }
}

/** The tool switched on alongside what the starter writes, so the full planner shows what was made. */
function withToolOn(calculator: Calculator, doc: Knotwork, raw: Raw, slices: Slices): Slices {
  const tool = CALCULATOR_TOOL[calculator];
  return hiddenToolIds(doc).has(tool) ? [...slices, ["tools", withTool(raw, tool, true)]] : slices;
}

export function startBudget(doc: Knotwork, raw: Raw, total: number): Slices {
  if (!(total > 0)) throw new Error("A budget needs a total above nothing.");
  return withToolOn("budget", doc, raw, [["crew", changePlan(changeBudget(record(raw["crew"]), total), usualPlan(total))]]);
}

const SPACING = 240;
const PER_ROW = 4;

export function startTables(doc: Knotwork, raw: Raw, tables: number, seats: number): Slices {
  if (tables < 1 || seats < 1) throw new Error("Tables need at least one table of one seat.");
  const seating = record(raw["seating"]);
  const added = Array.from({ length: tables }, (_, i) =>
    newTable({ label: `Table ${i + 1}`, capacity: seats, x: 150 + (i % PER_ROW) * SPACING, y: 150 + Math.floor(i / PER_ROW) * SPACING }),
  );
  const room = record(seating["room"]);
  const height = Math.max(typeof room["height"] === "number" ? room["height"] : 900, 150 + Math.ceil(tables / PER_ROW) * SPACING);
  return withToolOn("tables", doc, raw, [
    [
      "seating",
      { ...seating, room: { width: 1200, ...room, height }, tables: { ...record(seating["tables"]), ...Object.fromEntries(added.map((table) => [table.id, table])) } },
    ],
  ]);
}

export function startTimeline(doc: Knotwork, raw: Raw, moments: Array<[time: string, what: string]>): Slices {
  const plan = addMoments(doc, moments, new Set());
  if (!plan || plan.kind !== "write") throw new Error("An empty Timeline took none of the moments.");
  return withToolOn("timeline", doc, raw, plan.slices(raw));
}

export function startPhotos(doc: Knotwork, raw: Raw, shots: string[]): Slices {
  if (shots.length === 0) throw new Error("No photos to add.");
  const stored = record(raw["shots"]);
  const sections = Array.isArray(stored["sections"]) ? stored["sections"] : [];
  const section = { id: newId("sec"), name: "Family photos", shots: shots.map((label) => ({ id: newId("shot"), label, members: [], notes: "" })) };
  return withToolOn("photos", doc, raw, [["shots", { ...stored, sections: [...sections, section] }]]);
}
