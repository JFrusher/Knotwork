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

export const BRIEF_KINDS = ["kids", "sides", "topTable", "nearZone", "awayFromZone"] as const;
const MODES: Record<string, readonly string[]> = { kids: ["with-parents", "kids-table", "either"], sides: ["mix", "keep"] };

export interface BriefDraft {
  say: string;
  /** `mode` for kids and sides, `zone` for the zone rules ("" otherwise), `guests` as codes for the rest. */
  rules: Array<{ kind: string; mode: string; zone: string; guests: string[] }>;
}

export const BRIEF: Schema = {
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
          required: ["kind", "mode", "zone", "guests"],
          properties: {
            kind: { type: "string", enum: [...BRIEF_KINDS] },
            mode: { type: "string" },
            zone: { type: "string" },
            guests: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
  },
};

const MAX_RULES = 8;

/** What is wrong with each rule, by its place in the list; and with the list as a whole, under -1. */
export function briefProblems(draft: BriefDraft, facts: Facts): Map<number, string> {
  const problems = new Map<number, string>();
  const zoneKeys = facts.zones.map((z) => fold(safe(z)));
  if (draft.rules.length > MAX_RULES) problems.set(-1, `There are ${draft.rules.length} rules: give at most ${MAX_RULES}.`);
  draft.rules.forEach((rule, i) => {
    const modes = MODES[rule.kind];
    if (!(BRIEF_KINDS as readonly string[]).includes(rule.kind)) problems.set(i, `Rule ${i + 1}: "${rule.kind}" is not a kind of rule.`);
    else if (modes) {
      if (!modes.includes(rule.mode)) problems.set(i, `Rule ${i + 1}: ${rule.kind} mode must be one of ${modes.join(", ")}.`);
    } else {
      const unknown = rule.guests.find((code) => !GUEST_CODE.test(code) || !facts.codes.has(code));
      if (rule.guests.length === 0) problems.set(i, `Rule ${i + 1} names no guests.`);
      else if (unknown) problems.set(i, `Rule ${i + 1}: ${unknown} is nobody in this wedding.`);
      else if (rule.kind !== "topTable") {
        const matches = zoneKeys.filter((key) => key === fold(safe(rule.zone))).length;
        if (matches === 0) problems.set(i, `Rule ${i + 1}: "${rule.zone}" is not a zone on the floor plan.`);
        else if (matches > 1) problems.set(i, `Rule ${i + 1}: more than one zone is called "${rule.zone}" once punctuation is ignored, so I cannot tell which.`);
      }
    }
  });
  return problems;
}

/** A zone label as it travels in the tag: without the characters the tag is made of. Both ends compare labels this way. */
const safe = (text: string) => text.replace(/[[\]|>:,]/g, " ").replace(/\s+/g, " ").trim();

/** Her words, then the rules that check out as a card to confirm. Each rule is `kind>value`, guests as codes. */
export function briefReply(draft: BriefDraft, facts: Facts): string {
  const problems = briefProblems(draft, facts);
  const good = draft.rules.filter((_, i) => !problems.has(i)).slice(0, MAX_RULES);
  if (good.length === 0 && draft.rules.length > 0) return "I could not get those wishes right. Tell me again how you would like the seating?";
  if (good.length === 0) return untagged(draft.say) || "Tell me how you would like the seating, in your own words?";
  const value = (r: BriefDraft["rules"][number]) =>
    MODES[r.kind] ? r.mode : r.kind === "topTable" ? r.guests.join(",") : `${safe(r.zone)}:${r.guests.join(",")}`;
  return `${untagged(draft.say)}\n[[action:save-brief${good.map((r) => `|${r.kind}>${value(r)}`).join("")}]]`;
}

/** The inverse of `briefReply`'s tag: rules with guest codes and zone labels back as ids. What matches nobody is dropped. */
export function briefRulesFrom(
  pins: Array<[kind: string, value: string]>,
  ids: Record<string, string>,
  zones: Array<{ id: string; label: string }>,
  /** A zone label as the model saw it has guest names swapped for codes: this puts the names back. */
  restore: (text: string) => string,
): NewRule[] {
  return pins.flatMap(([kind, value]): NewRule[] => {
    const modes = MODES[kind];
    if (kind === "kids" && modes?.includes(value)) return [{ kind, mode: value as "with-parents" | "kids-table" | "either" }];
    if (kind === "sides" && modes?.includes(value)) return [{ kind, mode: value as "mix" | "keep" }];
    const [zoneLabel, codes] = kind === "topTable" ? ["", value] : value.split(":");
    const guestIds = (codes ?? "").split(",").map((code) => ids[code.trim()]).filter((id): id is string => Boolean(id));
    if (guestIds.length === 0) return [];
    if (kind === "topTable") return [{ kind, guestIds }];
    const wanted = fold(safe(restore(zoneLabel ?? "")));
    const named = zones.filter((z) => fold(safe(z.label)) === wanted);
    // Two zones that read the same once punctuation is gone are ambiguous: neither is chosen.
    const zone = named.length === 1 ? named[0] : undefined;
    return zone && (kind === "nearZone" || kind === "awayFromZone") ? [{ kind, zoneId: zone.id, guestIds }] : [];
  });
}
