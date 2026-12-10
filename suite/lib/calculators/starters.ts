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
const ROOM_WIDTH = 1200;
const LEFT = 150;
const GAP = 80;
// Banquet tables: a chair's width of table to a seat, and a table you can sit across.
const CM_PER_SEAT = 60;
const LONG_DEPTH_CM = 100;
// Seating's own scale, `DEFAULT_PPU`: pixels on the canvas per centimetre.
const PX_PER_CM = 0.7;

export type TableShape = "round" | "long";

export function startTables(doc: Knotwork, raw: Raw, tables: number, seats: number, shape: TableShape): Slices {
  if (tables < 1 || seats < 1) throw new Error("Tables need at least one table of one seat.");
  const seating = record(raw["seating"]);
  const long = shape === "long";
  // Long tables sit seats in two rows facing each other, the odd seat on the top row.
  const top = Math.ceil(seats / 2);
  const widthCm = top * CM_PER_SEAT;
  const stepX = long ? widthCm * PX_PER_CM + GAP : SPACING;
  const stepY = long ? LONG_DEPTH_CM * PX_PER_CM + 2 * GAP : SPACING;
  const perRow = long ? Math.max(1, Math.floor((ROOM_WIDTH - LEFT) / stepX)) : PER_ROW;
  const added = Array.from({ length: tables }, (_, i) => {
    const at = { label: `Table ${i + 1}`, capacity: seats, x: LEFT + (i % perRow) * stepX, y: LEFT + Math.floor(i / perRow) * stepY };
    return long
      ? newTable({
          ...at,
          type: "rect",
          perSideSeats: { top, bottom: seats - top, left: 0, right: 0 },
          sizeUnits: { shape: "rect", width: widthCm, height: LONG_DEPTH_CM },
        })
      : newTable(at);
  });
  const room = record(seating["room"]);
  const height = Math.max(typeof room["height"] === "number" ? room["height"] : 900, LEFT + Math.ceil(tables / perRow) * stepY);
  return withToolOn("tables", doc, raw, [
    [
      "seating",
      { ...seating, room: { width: ROOM_WIDTH, ...room, height }, tables: { ...record(seating["tables"]), ...Object.fromEntries(added.map((table) => [table.id, table])) } },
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
