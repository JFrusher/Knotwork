import type { Knotwork, SliceName } from "@jfrusher/knotwork";
import { z } from "zod";
import { addMoments } from "@/lib/assistant/makers";
import { newId } from "@/lib/model/ids";
import { newTable } from "@/lib/model/factories";
import { readGuests, readSeating } from "@/lib/model/slices";
import { changeBudget } from "@/lib/money/edit";

/**
 * What a public calculator hands to the app: carried in the address after
 * `#keep=`, offered in the tool it belongs to, and written only once the
 * person says yes. The address is anyone's to write, so it is read strictly.
 */
const KEY = "#keep=";

const handoffSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("budget"), budget: z.number().int().positive().max(100_000_000) }),
  z.object({
    kind: z.literal("moments"),
    moments: z.array(z.tuple([z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), z.string().min(1).max(80)])).min(1).max(20),
  }),
  z.object({ kind: z.literal("tables"), tables: z.number().int().min(1).max(60), seats: z.number().int().min(1).max(30) }),
  z.object({ kind: z.literal("shots"), shots: z.array(z.string().min(1).max(120)).min(1).max(30) }),
]);
export type Handoff = z.infer<typeof handoffSchema>;

const TOOL: Record<Handoff["kind"], string> = { budget: "/money", moments: "/timeline", tables: "/seating", shots: "/group-shots" };

export const handoffHref = (handoff: Handoff): string => `${TOOL[handoff.kind]}${KEY}${encodeURIComponent(JSON.stringify(handoff))}`;

export function readHandoff(hash: string): Handoff | null {
  if (!hash.startsWith(KEY)) return null;
  try {
    const parsed = handoffSchema.safeParse(JSON.parse(decodeURIComponent(hash.slice(KEY.length))));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Raw) : {});

/** What the offer says, and the slices it writes; null when it would change nothing. */
export interface HandoffPlan {
  title: string;
  body: string;
  label: string;
  slices: (raw: Raw) => Array<[SliceName, unknown]>;
}

const SPACING = 240;
const PER_ROW = 4;

export function planHandoff(handoff: Handoff, doc: Knotwork): HandoffPlan | null {
  switch (handoff.kind) {
    case "budget":
      return {
        title: "Use this budget?",
        body: `Your total budget becomes ${handoff.budget.toLocaleString()}. Nothing else in Money changes, and Undo takes it back.`,
        label: "the budget from the calculator",
        slices: (raw) => [["crew", changeBudget(record(raw["crew"]), handoff.budget)]],
      };
    case "moments": {
      const plan = addMoments(doc, handoff.moments, new Set());
      if (!plan || plan.kind !== "write") return null;
      return {
        title: `Add ${plan.steps.length} moments to your Timeline?`,
        body: "Moments already on it are left as they are. Undo takes them back.",
        label: "the timeline template",
        slices: plan.slices,
      };
    }
    case "tables": {
      const below = Math.max(0, ...Object.values(readSeating(doc).tables).map((table) => table.y));
      return {
        title: `Add ${handoff.tables} tables of ${handoff.seats}?`,
        body: "Round guest tables are added below any you have, nobody seated yet. Add a top table from the palette. Undo takes them back.",
        label: "tables from the calculator",
        slices: (raw) => {
          const seating = record(raw["seating"]);
          const existing = record(seating["tables"]);
          const count = Object.keys(existing).length;
          const added = Array.from({ length: handoff.tables }, (_, i) =>
            newTable({
              label: `Table ${count + i + 1}`,
              capacity: handoff.seats,
              x: 150 + (i % PER_ROW) * SPACING,
              y: (count ? below + SPACING : 150) + Math.floor(i / PER_ROW) * SPACING,
            }),
          );
          return [["seating", { ...seating, tables: { ...existing, ...Object.fromEntries(added.map((table) => [table.id, table])) } }]];
        },
      };
    }
    case "shots":
      return {
        title: `Add ${handoff.shots.length} family photos?`,
        // Group shots shows nothing until there are guests, so say where the list went.
        body: `They go in a new Family photos section. ${
          Object.keys(readGuests(doc)).length ? "Add who is in each from your guest list." : "You will see them in Group shots once your guest list is in."
        } Undo takes them back.`,
        label: "the family photo list",
        slices: (raw) => {
          const shots = record(raw["shots"]);
          const sections = Array.isArray(shots["sections"]) ? shots["sections"] : [];
          const section = { id: newId("sec"), name: "Family photos", shots: handoff.shots.map((label) => ({ id: newId("shot"), label, members: [], notes: "" })) };
          return [["shots", { ...shots, sections: [...sections, section] }]];
        },
      };
  }
}
