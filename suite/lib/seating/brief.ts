import type { Knotwork } from "@jfrusher/knotwork";
import { z } from "zod";
import { cached } from "@/lib/model/slices";

/**
 * What the couple told Charis about their seating, in the wedding file's
 * `seatingBrief` slice: their answers, the rules made of them, and who is
 * pinned to which table.
 *
 * The slice is loose: whatever is in a file is read as far as it makes sense,
 * and what does not is dropped, never thrown at. A rule the file got wrong is
 * a rule the couple answers again, not a seating plan that will not open.
 */
export const EMPHASES = ["families-tight", "mix-sides", "even-tables"] as const;
export type Emphasis = (typeof EMPHASES)[number];

const ids = z.array(z.string());
const by = z.string();
/** How much a wish matters, 1 to 10: 10 is close to a must. */
const weight = z.number().min(1).max(10);
/** Weighted wishes about where guests sit among tables, and about guests among themselves; the rest of a weighted rule's shape is in `ruleSchema`. */
export const TABLE_WISHES = ["onTables", "notOnTables", "nearTables"] as const;
export const GUEST_WISHES = ["sameTable", "spreadOut", "nearEachOther", "nearTopTable", "awayFromTopTable"] as const;
const ruleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("topTable"), guestIds: ids, by }),
  z.object({ kind: z.literal("kids"), mode: z.enum(["with-parents", "kids-table", "either"]), by }),
  z.object({ kind: z.literal("sides"), mode: z.enum(["mix", "keep"]), by }),
  z.object({ kind: z.literal("nearZone"), zoneId: z.string(), guestIds: ids, by }),
  z.object({ kind: z.literal("awayFromZone"), zoneId: z.string(), guestIds: ids, by }),
  ...TABLE_WISHES.map((kind) => z.object({ kind: z.literal(kind), guestIds: ids, tableIds: ids, weight, by })),
  ...GUEST_WISHES.map((kind) => z.object({ kind: z.literal(kind), guestIds: ids, weight, by })),
  z.object({ kind: z.literal("farApart"), guestIds: ids, otherIds: ids, weight, by }),
  z.object({ kind: z.literal("maxPerTable"), guestIds: ids, max: z.number().int().min(1), weight, by }),
  z.object({ kind: z.literal("atLeast"), guestIds: ids, otherIds: ids, max: z.number().int().min(1), weight, by }),
  z.object({ kind: z.literal("eachFamily"), guestIds: ids, weight, by }),
  z.object({ kind: z.literal("nextTo"), guestIds: ids.length(2), weight, by }),
]);

/**
 * Kinds added after the first release are stored under their own key: a tab
 * still running an older version drops a kind it does not know from `rules`,
 * but keeps a key it does not know.
 */
const LATER: ReadonlySet<Rule["kind"]> = new Set<Rule["kind"]>(["atLeast", "eachFamily", "nextTo"]);

/** One thing the couple wants, and the question it came from. */
export type Rule = z.infer<typeof ruleSchema>;
/** A rule as a question makes it: the question's id is filled in by `answerQuestion`. */
export type NewRule = Rule extends infer R ? (R extends Rule ? Omit<R, "by"> : never) : never;

export interface SeatingBrief {
  /** Question id to the choice made. A question answered is not asked again. */
  answers: Record<string, string>;
  rules: Rule[];
  emphasis: Emphasis;
  /** Guest id to table id: a guest the engine never moves. */
  pins: Record<string, string>;
  /** The couple chose not to be asked the questions. */
  skipped: boolean;
}

export function emptySeatingBrief(): SeatingBrief {
  return { answers: {}, rules: [], emphasis: "families-tight", pins: {}, skipped: false };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function stringsOf(v: unknown): Record<string, string> {
  if (!isRecord(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** A brief as stored, read as far as it makes sense. */
export function parseSeatingBrief(stored: unknown): SeatingBrief {
  const raw: Record<string, unknown> = isRecord(stored) ? stored : {};
  const rules: Rule[] = [];
  const answers = stringsOf(raw["answers"]);
  for (const r of [raw["rules"], raw["laterRules"]].flatMap((list): unknown[] => (Array.isArray(list) ? list : []))) {
    const parsed = ruleSchema.safeParse(r);
    if (parsed.success) rules.push(parsed.data);
    // A rule an answer made that no longer reads: ask the question again.
    else if (isRecord(r) && typeof r["by"] === "string") delete answers[r["by"]];
  }
  const emphasis = EMPHASES.find((e) => e === raw["emphasis"]) ?? "families-tight";
  return { answers, rules, emphasis, pins: stringsOf(raw["pins"]), skipped: raw["skipped"] === true };
}

export function readSeatingBrief(doc: Knotwork): SeatingBrief {
  return cached(doc, "seatingBrief", () => parseSeatingBrief(doc.seatingBrief));
}

/** The brief with one question answered: its earlier rules replaced, everyone else's kept. */
export function answerQuestion(brief: SeatingBrief, questionId: string, choice: string, rules: NewRule[]): SeatingBrief {
  const emphasis = questionId === "emphasis" ? (EMPHASES.find((e) => e === choice) ?? brief.emphasis) : brief.emphasis;
  return {
    ...brief,
    emphasis,
    answers: { ...brief.answers, [questionId]: choice },
    rules: [...brief.rules.filter((r) => r.by !== questionId), ...rules.map((r) => ({ ...r, by: questionId }) as Rule)],
  };
}

/**
 * The brief with one wish dropped: by what it says, as its place may have moved.
 * A question whose last rule goes is asked again.
 */
export function withoutRule(brief: SeatingBrief, rule: object): SeatingBrief {
  const gone = JSON.stringify(rule);
  const rules = brief.rules.filter((r) => JSON.stringify(r) !== gone);
  const asked = new Set(rules.map((r) => r.by));
  const emptied = new Set(brief.rules.filter((r) => !asked.has(r.by)).map((r) => r.by));
  const answers = Object.fromEntries(Object.entries(brief.answers).filter(([id]) => !emptied.has(id)));
  return { ...brief, rules, answers };
}

/** The write that stores a brief, keeping whatever else the stored slice holds. */
export function briefWrite(raw: Record<string, unknown>, brief: SeatingBrief): ["seatingBrief", unknown] {
  const stored = raw["seatingBrief"];
  const rules = brief.rules.filter((r) => !LATER.has(r.kind));
  const laterRules = brief.rules.filter((r) => LATER.has(r.kind));
  return ["seatingBrief", { ...(typeof stored === "object" && stored !== null ? stored : {}), ...brief, rules, laterRules }];
}

/** The brief as if the questions had never been asked: wishes in their own words and pins are kept. */
export function resetAnswers(brief: SeatingBrief): SeatingBrief {
  return { ...brief, answers: {}, rules: brief.rules.filter((r) => r.by === WISHES), emphasis: "families-tight", skipped: false };
}

/** Rules Charis drafted from the couple's own words, as `by` records them. */
export const WISHES = "wishes";
