import { contactDetails } from "./guard";
import { fold } from "./mentions";
import type { Schema } from "./provider";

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
}

const CODE = /\b[GPCS]\d+\b/g;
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
