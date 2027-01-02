import { contactDetails } from "./guard";
import { fold } from "./mentions";
import type { Schema } from "./provider";
import type { NewRule } from "@/lib/seating/brief";

/**
 * Plans Charis drafts as JSON, checked here before anyone sees them.
 *
 * The provider keeps the draft to its schema; these check what a schema
 * cannot: that a date is real and still ahead, that a code is someone in this
 * wedding, that a message has no codes or contact details in it. What does not
 * check out goes back to the model once, with the problems; whatever still does
 * not is left out. The offer at the end is written here, never by the model.
 */

/** What a draft is checked against: the wedding as the browser sent it. */
export interface Facts {
  today: string;
  /** The wedding's date, or "" if not set. */
  date: string;
  /** Every code in the wedding. */
  codes: Set<string>;
  /** What is on the run of the day already. */
  day: Array<{ time: string; what: string }>;
  /** The labels of the zones on the floor plan. */
  zones: string[];
  /** The labels of the tables on the floor plan. */
  tables: string[];
}

const CODE = /\b[GPCS]\d+\b/g;
const GUEST_CODE = /^G\d+$/;
const MAX_TASKS = 12;

// ── A plan of tasks ──────────────────────────────────────────────────────────

export interface TasksDraft {
  say: string;
  tasks: Array<{ task: string; due: string }>;
}

export const TASKS: Schema = {
  name: "plan",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "tasks"],
    properties: {
      say: { type: "string" },
      tasks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["task", "due"],
          properties: { task: { type: "string" }, due: { type: "string" } },
        },
      },
    },
  },
};

/** What is wrong with each task, by its place in the list; and with the plan as a whole, under -1. */
export function taskProblems(draft: TasksDraft, facts: Facts): Map<number, string> {
  const problems = new Map<number, string>();
  if (draft.tasks.length === 0) problems.set(-1, "There are no tasks: give at least one.");
  if (draft.tasks.length > MAX_TASKS) problems.set(-1, `There are ${draft.tasks.length} tasks: give at most ${MAX_TASKS}.`);
  draft.tasks.forEach(({ task, due }, i) => {
    const name = `"${task}"`;
    if (task.trim().length < 3) problems.set(i, `Task ${i + 1} has no words.`);
    else if (!realDate(due)) problems.set(i, `${name}: "${due}" is not a date written YYYY-MM-DD.`);
    else if (due < facts.today) problems.set(i, `${name}: ${due} has passed; today is ${facts.today}.`);
    else if (contactDetails(task)) problems.set(i, `${name} has ${contactDetails(task)} in it; take it out.`);
    else {
      const unknown = (task.match(CODE) ?? []).find((code) => !facts.codes.has(code));
      if (unknown) problems.set(i, `${name}: ${unknown} is nobody in this wedding.`);
    }
  });
  return problems;
}

/** The plan as Charis says it: her words, then the offer, built from the tasks that check out. */
export function tasksReply(draft: TasksDraft, facts: Facts): string {
  const problems = taskProblems(draft, facts);
  const good = draft.tasks.filter((_, i) => !problems.has(i)).slice(0, MAX_TASKS);
  if (good.length === 0) return "I could not make a plan with dates that work. Tell me a little more about what you need, and by when?";
  // The offer's own separators, out of the words.
  const safe = (text: string) => text.replace(/[[\]|>]/g, " ").replace(/\s+/g, " ").trim();
  return `${untagged(draft.say)}\n[[action:add-tasks${good.map(({ task, due }) => `|${safe(task)}>${due}`).join("")}]]`;
}

// ── A nudge to guests yet to reply ───────────────────────────────────────────

export interface NudgeDraft {
  message: string;
}

export const NUDGE: Schema = {
  name: "nudge",
  schema: { type: "object", additionalProperties: false, required: ["message"], properties: { message: { type: "string" } } },
};

export function nudgeProblems(draft: NudgeDraft): string[] {
  const problems: string[] = [];
  const { message } = draft;
  if (!message.trimStart().startsWith("Hi {name},")) problems.push('Start the message exactly "Hi {name},".');
  if (!message.includes("{couple}")) problems.push('Sign it "{couple}".');
  if (message.split("{name}").length > 2) problems.push("Write one message: the app sends the same one to each guest.");
  if (/\b[GPCS]\d+\b/.test(message)) problems.push("Take the codes out: the message goes to the guest as it is.");
  const contact = contactDetails(message);
  if (contact) problems.push(`Take out ${contact}.`);
  if (message.length > 1200) problems.push("Make it shorter: a few sentences.");
  return problems;
}

/** The nudge, then the offer to send it: only once it checks out. */
export function nudgeReply(draft: NudgeDraft): string {
  if (nudgeProblems(draft).length > 0) return "I could not get that message right. Tell me what you would like it to say?";
  return `${untagged(draft.message)}\n[[action:chase-list]]`;
}

// ── Moments for the run of the day ──────────────────────────────────────────

export interface MomentsDraft {
  say: string;
  moments: Array<{ time: string; what: string }>;
}

export const MOMENTS: Schema = {
  name: "moments",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "moments"],
    properties: {
      say: { type: "string" },
      moments: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["time", "what"],
          properties: { time: { type: "string" }, what: { type: "string" } },
        },
      },
    },
  },
};

const MAX_MOMENTS = 16;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** What is wrong with each moment, by its place in the list; and with the list as a whole, under -1. None at all is fine: then she only talks. */
export function momentProblems(draft: MomentsDraft, facts: Facts): Map<number, string> {
  const problems = new Map<number, string>();
  const onDay = new Map(facts.day.map(({ time, what }) => [fold(what.trim()), time]));
  if (draft.moments.length > MAX_MOMENTS) problems.set(-1, `There are ${draft.moments.length} moments: give at most ${MAX_MOMENTS}.`);
  draft.moments.forEach(({ time, what }, i) => {
    const name = `"${what}"`;
    if (what.trim().length < 2) problems.set(i, `Moment ${i + 1} has no words.`);
    else if (!CLOCK.test(time)) problems.set(i, `${name}: "${time}" is not a time written HH:MM, 24-hour.`);
    else if (contactDetails(what)) problems.set(i, `${name} has ${contactDetails(what)} in it; take it out.`);
    else if (onDay.has(fold(what.trim()))) problems.set(i, `${name} is on the day already, at ${onDay.get(fold(what.trim()))}: leave it out, and in \`say\` tell them to move it on the Timeline.`);
    else {
      const unknown = (what.match(CODE) ?? []).find((code) => !facts.codes.has(code));
      if (unknown) problems.set(i, `${name}: ${unknown} is nobody in this wedding.`);
    }
  });
  return problems;
}

/** Her words, then the moments that check out as a card for the Timeline. */
export function momentsReply(draft: MomentsDraft, facts: Facts): string {
  const problems = momentProblems(draft, facts);
  const good = draft.moments.filter((_, i) => !problems.has(i)).slice(0, MAX_MOMENTS);
  // Her words were written about moments that did not check out: they would describe a card that is not there.
  if (good.length === 0 && draft.moments.length > 0) return "I could not get those moments right. Tell me again what you would like, and when?";
  if (good.length === 0) return untagged(draft.say) || "Tell me which moments you would like on the day, and roughly when?";
  const safe = (text: string) => text.replace(/[[\]|>]/g, " ").replace(/\s+/g, " ").trim();
  return `${untagged(draft.say)}\n[[action:add-moments${good.map(({ time, what }) => `|${time}>${safe(what)}`).join("")}]]`;
}

// ── Jobs for the blocks of the day ──────────────────────────────────────────

export interface JobsDraft {
  say: string;
  jobs: Array<{ block: string; job: string }>;
}

export const JOBS: Schema = {
  name: "jobs",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "jobs"],
    properties: {
      say: { type: "string" },
      jobs: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["block", "job"],
          properties: { block: { type: "string" }, job: { type: "string" } },
        },
      },
    },
  },
};

export const MAX_JOBS = 20;

/** What is wrong with each job, by its place in the list; and with the list as a whole, under -1. None at all is fine: then she only talks. */
export function jobProblems(draft: JobsDraft, facts: Facts): Map<number, string> {
  const problems = new Map<number, string>();
  const blocks = new Set(facts.day.map(({ what }) => fold(what.trim())));
  if (draft.jobs.length > MAX_JOBS) problems.set(-1, `There are ${draft.jobs.length} jobs: give at most ${MAX_JOBS}.`);
  draft.jobs.forEach(({ block, job }, i) => {
    const name = `"${job}"`;
    if (job.trim().length < 3) problems.set(i, `Job ${i + 1} has no words.`);
    else if (!blocks.has(fold(block.trim()))) problems.set(i, `${name}: "${block}" is not on the day; use a block's name exactly as in \`day\`.`);
    else if (contactDetails(job)) problems.set(i, `${name} has ${contactDetails(job)} in it; take it out.`);
    else {
      const unknown = (job.match(CODE) ?? []).find((code) => !facts.codes.has(code));
      if (unknown) problems.set(i, `${name}: ${unknown} is nobody in this wedding.`);
    }
  });
  return problems;
}

/** Her words, then the jobs that check out as a card for Delegation. */
export function jobsReply(draft: JobsDraft, facts: Facts): string {
  const problems = jobProblems(draft, facts);
  const good = draft.jobs.filter((_, i) => !problems.has(i)).slice(0, MAX_JOBS);
  if (good.length === 0 && draft.jobs.length > 0) return "I could not get those jobs right. Tell me again what you would like, and for which part of the day?";
  if (good.length === 0) return untagged(draft.say) || "Which part of the day shall I think through the jobs for?";
  const safe = (text: string) => text.replace(/[[\]|>]/g, " ").replace(/\s+/g, " ").trim();
  return `${untagged(draft.say)}\n[[action:add-jobs${good.map(({ block, job }) => `|${safe(block)}>${safe(job)}`).join("")}]]`;
}

// ── A supplier's quote, for Money ───────────────────────────────────────────

/** Figures as written digits, "" for not in the quote: a schema's null is not kept by every provider. */
export interface QuoteDraft {
  say: string;
  supplier: string;
  cost: string;
  deposit: string;
  balanceDue: string;
}

export const QUOTE: Schema = {
  name: "quote",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "supplier", "cost", "deposit", "balanceDue"],
    properties: {
      say: { type: "string" },
      supplier: { type: "string" },
      cost: { type: "string" },
      deposit: { type: "string" },
      balanceDue: { type: "string" },
    },
  },
};

const FIGURE = /^\d+(\.\d{1,2})?$/;

/** What is wrong with the figures read. No supplier and no figures is fine: then she only talks. */
export function quoteProblems(draft: QuoteDraft): string[] {
  const { supplier, cost, deposit, balanceDue } = draft;
  if (!supplier.trim() && !cost && !deposit && !balanceDue) return [];
  const problems: string[] = [];
  if (!supplier.trim()) problems.push("`supplier` is empty: say which supplier, as the quote or the person names them, or an S code.");
  else if (contactDetails(supplier)) problems.push(`\`supplier\` has ${contactDetails(supplier)} in it; give only the name.`);
  if (!cost && !deposit && !balanceDue) problems.push("No figures: give the cost, the deposit or the date the balance is due.");
  for (const [field, value] of [["cost", cost], ["deposit", deposit]] as const) {
    if (value && !FIGURE.test(value)) problems.push(`\`${field}\` "${value}" is not a plain number: digits only, no sign or commas.`);
  }
  if (FIGURE.test(cost) && FIGURE.test(deposit) && Number(deposit) > Number(cost)) problems.push(`The deposit ${deposit} is more than the cost ${cost}.`);
  if (balanceDue && !realDate(balanceDue)) problems.push(`\`balanceDue\` "${balanceDue}" is not a real date, YYYY-MM-DD.`);
  return problems;
}

/** Her words, then the figures as a card for Money: only once they all check out. */
export function quoteReply(draft: QuoteDraft): string {
  const say = untagged(draft.say);
  if (!draft.supplier.trim() || quoteProblems(draft).length > 0) return say || "Paste the quote, and tell me which supplier it is from?";
  const safe = (text: string) => text.replace(/[[\]|>]/g, " ").replace(/\s+/g, " ").trim();
  const pins = [["supplier", safe(draft.supplier)], ["cost", draft.cost], ["deposit", draft.deposit], ["due", draft.balanceDue]].filter(([, value]) => value);
  return `${say}\n[[action:read-quote${pins.map(([key, value]) => `|${key}>${value}`).join("")}]]`;
}

/** Her words with no tags of their own: the app reads the first offer in a reply, and that must be the checked one. */
function untagged(text: string): string {
  return text.replace(/\[\[|\]\]/g, " ").trim();
}

/** An ISO date that is on the calendar: the model can write 2027-02-30. */
export function realDate(iso: string): boolean {
  const when = new Date(`${iso}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(when.getTime()) && when.toISOString().startsWith(iso);
}

// ── What they want from the seating, in their own words ─────────────────────

/** The weighted kinds, and what each needs besides guests and a weight: tables by label, other guests, a limit, a smallest number of guests. */
const WEIGHTED: Record<string, { tables?: true; others?: true; max?: true; least?: number; most?: number; later?: true }> = {
  onTables: { tables: true },
  notOnTables: { tables: true },
  nearTables: { tables: true },
  sameTable: { least: 2 },
  spreadOut: { least: 2 },
  nearEachOther: { least: 2 },
  nearTopTable: {},
  awayFromTopTable: {},
  farApart: { others: true },
  maxPerTable: { max: true, least: 2 },
  atLeast: { others: true, max: true, later: true },
  // Its guests are the ones it leaves out, so there may be none.
  eachFamily: { least: 0, later: true },
  nextTo: { least: 2, most: 2, later: true },
};
export const BRIEF_KINDS = ["kids", "sides", "topTable", "nearZone", "awayFromZone", ...Object.keys(WEIGHTED)] as const;
const MODES: Record<string, readonly string[]> = { kids: ["with-parents", "kids-table", "either"], sides: ["mix", "keep"] };

export interface BriefDraft {
  say: string;
  /** `mode` for kids and sides, `zone` for the zone rules, `tables` (labels), `others` (codes), `max` and `weight` (1 to 10) for the weighted kinds; "", empty or 0 otherwise. `guests` as codes. */
  rules: Array<{ kind: string; mode: string; zone: string; guests: string[]; tables: string[]; others: string[]; max: number; weight: number }>;
}

/** The kinds she may draft: the later ones only with the new seating on, as the old engine takes no notice of them. */
const kindsFor = (richer: boolean) => BRIEF_KINDS.filter((kind) => richer || !WEIGHTED[kind]?.later);

export const briefSchema = (richer: boolean): Schema => ({
  name: "brief",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["say", "rules"],
    properties: {
      say: { type: "string" },
      rules: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["kind", "mode", "zone", "guests", "tables", "others", "max", "weight"],
          properties: {
            kind: { type: "string", enum: kindsFor(richer) },
            mode: { type: "string" },
            zone: { type: "string" },
            guests: { type: "array", items: { type: "string" } },
            tables: { type: "array", items: { type: "string" } },
            others: { type: "array", items: { type: "string" } },
            max: { type: "number" },
            weight: { type: "number" },
          },
        },
      },
    },
  },
});

const MAX_RULES = 8;

/** What is wrong with each rule, by its place in the list; and with the list as a whole, under -1. */
export function briefProblems(draft: BriefDraft, facts: Facts, richer = false): Map<number, string> {
  const problems = new Map<number, string>();
  const zoneKeys = facts.zones.map((z) => fold(safe(z)));
  const tableKeys = facts.tables.map((t) => fold(safe(t)));
  const unknownCode = (codes: string[]) => codes.find((code) => !GUEST_CODE.test(code) || !facts.codes.has(code));
  /** What is wrong with a label that must be exactly one of `keys`. */
  const labelProblem = (label: string, keys: string[], what: string) => {
    const matches = keys.filter((key) => key === fold(safe(label))).length;
    return matches === 0 ? `"${label}" is not a ${what} on the floor plan.` : matches > 1 ? `more than one ${what} is called "${label}" once punctuation is ignored, so I cannot tell which.` : null;
  };
  if (draft.rules.length > MAX_RULES) problems.set(-1, `There are ${draft.rules.length} rules: give at most ${MAX_RULES}.`);
  draft.rules.forEach((rule, i) => {
    const at = `Rule ${i + 1}: `;
    const modes = MODES[rule.kind];
    const spec = WEIGHTED[rule.kind];
    const unknown = unknownCode([...rule.guests, ...(spec?.others ? rule.others : [])]);
    const why =
      !(kindsFor(richer) as readonly string[]).includes(rule.kind) ? `"${rule.kind}" is not a kind of rule.`
      : modes ? (modes.includes(rule.mode) ? null : `${rule.kind} mode must be one of ${modes.join(", ")}.`)
      : rule.guests.length === 0 && spec?.least !== 0 ? "it names no guests."
      : unknown ? `${unknown} is nobody in this wedding.`
      : spec && !(rule.weight >= 1 && rule.weight <= 10) ? "weight must be from 1 to 10."
      : spec?.least && rule.guests.length < spec.least ? `${rule.kind} needs at least ${spec.least} guests.`
      : spec?.most && rule.guests.length > spec.most ? `${rule.kind} takes ${spec.most} guests at most.`
      : spec?.others && rule.others.length === 0 ? `${rule.kind} names nobody to keep away from.`
      : spec?.max && !(Number.isInteger(rule.max) && rule.max >= 1) ? `${rule.kind} needs a whole number limit of at least 1.`
      : rule.kind === "atLeast" && rule.max > rule.others.length ? "atLeast asks for more of the others than it names."
      : spec?.tables ? (rule.tables.length === 0 ? `${rule.kind} names no tables.` : rule.tables.map((t) => labelProblem(t, tableKeys, "table")).find(Boolean) ?? null)
      : rule.kind === "nearZone" || rule.kind === "awayFromZone" ? labelProblem(rule.zone, zoneKeys, "zone")
      : null;
    if (why) problems.set(i, at + why);
  });
  return problems;
}

/** A zone label as it travels in the tag: without the characters the tag is made of. Both ends compare labels this way. */
const safe = (text: string) => text.replace(/[[\]|>:,;]/g, " ").replace(/\s+/g, " ").trim();

/** Her words, then the rules that check out as a card to confirm. Each rule is `kind>value`, guests as codes. */
export function briefReply(draft: BriefDraft, facts: Facts, richer = false): string {
  const problems = briefProblems(draft, facts, richer);
  const good = draft.rules.filter((_, i) => !problems.has(i)).slice(0, MAX_RULES);
  if (good.length === 0 && draft.rules.length > 0) return "I could not get those wishes right. Tell me again how you would like the seating?";
  if (good.length === 0) return untagged(draft.say) || "Tell me how you would like the seating, in your own words?";
  const value = (r: BriefDraft["rules"][number]) =>
    MODES[r.kind] ? r.mode
    : r.kind === "topTable" ? r.guests.join(",")
    : WEIGHTED[r.kind] ? `${r.guests.join(",")}:${r.tables.map(safe).join(";")}:${r.others.join(",")}:${r.max}:${r.weight}`
    : `${safe(r.zone)}:${r.guests.join(",")}`;
  return `${untagged(draft.say)}\n[[action:save-brief${good.map((r) => `|${r.kind}>${value(r)}`).join("")}]]`;
}

/** The inverse of `briefReply`'s tag: rules with guest codes and zone or table labels back as ids. What matches nobody is dropped. */
export function briefRulesFrom(
  pins: Array<[kind: string, value: string]>,
  ids: Record<string, string>,
  zones: Array<{ id: string; label: string }>,
  tables: Array<{ id: string; label: string }>,
  /** The model saw labels with guest names swapped for codes: this swaps the real labels the same way. */
  clean: (text: string) => string,
): NewRule[] {
  const guestsOf = (codes: string | undefined) => [...new Set((codes ?? "").split(",").map((code) => ids[code.trim()]).filter((id): id is string => Boolean(id)))];
  /** The one thing with this label, or nothing: two that read the same once punctuation is gone are ambiguous, and neither is chosen. */
  const named = (things: Array<{ id: string; label: string }>, label: string | undefined) => {
    const wanted = fold(safe(label ?? ""));
    const found = things.filter((t) => fold(safe(clean(t.label))) === wanted);
    return found.length === 1 ? found[0] : undefined;
  };
  const weightOf = (text: string | undefined) => Math.min(10, Math.max(1, Math.round(Number(text) || 5)));
  return pins.flatMap(([kind, value]): NewRule[] => {
    const modes = MODES[kind];
    if (kind === "kids" && modes?.includes(value)) return [{ kind, mode: value as "with-parents" | "kids-table" | "either" }];
    if (kind === "sides" && modes?.includes(value)) return [{ kind, mode: value as "mix" | "keep" }];
    const spec = WEIGHTED[kind];
    if (spec) {
      const [codes, labels, others, max, weight] = value.split(":");
      const guestIds = guestsOf(codes);
      const tableIds = (labels ?? "").split(";").map((label) => named(tables, label)?.id).filter((id): id is string => Boolean(id));
      const otherIds = guestsOf(others);
      const limit = Math.max(1, Math.round(Number(max) || 1));
      const ok = guestIds.length >= (spec.least ?? 1) && guestIds.length <= (spec.most ?? Infinity) && (!spec.tables || tableIds.length > 0) && (!spec.others || otherIds.length > 0);
      return ok ? [{ kind, guestIds, ...(spec.tables ? { tableIds } : {}), ...(spec.others ? { otherIds } : {}), ...(spec.max ? { max: limit } : {}), weight: weightOf(weight) } as NewRule] : [];
    }
    const [zoneLabel, codes] = kind === "topTable" ? ["", value] : value.split(":");
    const guestIds = guestsOf(codes);
    if (guestIds.length === 0) return [];
    if (kind === "topTable") return [{ kind, guestIds }];
    const zone = named(zones, zoneLabel);
    return zone && (kind === "nearZone" || kind === "awayFromZone") ? [{ kind, zoneId: zone.id, guestIds }] : [];
  });
}
