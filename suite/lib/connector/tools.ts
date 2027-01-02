import { z } from "zod";
import { mergeSlice, migrate, SLICE_NAMES, type Knotwork, type SliceName } from "@jfrusher/knotwork";
import { planAction, type ActionId, type Steer } from "@/lib/assistant/actions";
import { seatGuests, type GuestSlices } from "@/lib/guests/edit";
import { readSeating } from "@/lib/model/slices";
import type { AccountsStore } from "@/lib/accounts/store";
import type { DocumentStore } from "@/lib/documents/store";
import { listWeddingsHandler } from "@/lib/accounts/handlers";
import { saveDocumentHandler } from "@/lib/documents/handlers";
import { recipient, withDrafts } from "@/lib/outbox/outbox";
import { check } from "@/lib/server/check";
import { hide, restore } from "./contacts";

/**
 * What Claude can do with a wedding once one of the couple lets it in: read
 * it, change it, and put messages in the To send tray. Nothing here sends:
 * one of the couple presses Send, in Knotwork. Contact details stay out of
 * everything Claude reads (contacts.ts).
 */
export interface Context {
  userId: string;
  accounts: AccountsStore;
  documents: DocumentStore;
  today: string;
  now: string;
}

/** Whether Claude may replace each slice. `day` is worked out from the others; the tray only takes drafts; the tally is the couple's own use, counted by the app. */
const MAY_EDIT: Record<SliceName, boolean> = {
  event: true,
  guests: true,
  seating: true,
  day: false,
  crew: true,
  stationery: true,
  shots: true,
  timeline: true,
  tools: true,
  cast: true,
  ceremony: true,
  boxes: true,
  bar: true,
  charis: true,
  outbox: false,
  seatingBrief: true,
  rsvp: true,
  tally: false,
  site: true,
  style: true,
  // Figures copied off a supplier's own paper: read, never rewritten.
  quotes: false,
  tableSetups: true,
  // Claude is not told about them yet.
  sittings: false,
};
const EDITABLE = SLICE_NAMES.filter((slice) => MAY_EDIT[slice]) as [string, ...string[]];

const wedding = z.string().uuid().describe("A wedding id from list_weddings.");

/**
 * Charis's changes, for Claude too: the same planners decide what moves, so a
 * change made from Claude is the one Charis would have offered. Only the ones
 * that change the wedding; her lists to copy carry contact details.
 */
const CHANGES = {
  "seat-unseated": "Seat guests who have no table yet, by who they know. Use seat to put named guests at named tables.",
  "separate-clashes": "Move guests apart who are marked as not to sit together.",
  "keep-company": "Move guests to a table with someone they know, if they sit among strangers.",
  "reseat-all": "Seat everyone again from scratch, by who they know.",
  "clear-seating": "Take every guest off their table, keeping a snapshot to restore. Tables and rules stay.",
  "crew-jobs": "Give unassigned jobs on the day to the helpers best placed to do them.",
  "add-tasks": "Add tasks to the checklist. Give them in tasks, each with a label and, if known, a due date.",
  "tick-tasks": "Tick off checklist tasks that are done. Name them in tasks by label.",
  "add-moments": "Add moments to the day's timeline. Give them in moments, each with a time and a label.",
  "fill-bar": "Fill in the drinks to buy, from the guest list and the day.",
  "seed-boxes": "Make packing boxes for the day from the timeline and the venue's rooms.",
  "read-quote": "Record a supplier's quote: give quote with supplier, cost, deposit and due.",
} as const satisfies Partial<Record<ActionId, string>>;
type Change = keyof typeof CHANGES;
const CHANGE_IDS = Object.keys(CHANGES) as [Change, ...Change[]];

const steer = {
  change: z.enum(CHANGE_IDS).describe(Object.entries(CHANGES).map(([id, does]) => `${id}: ${does}`).join("\n")),
  seat: z.array(z.object({ guest_id: z.string().min(1), table: z.string().min(1).describe("The table's label, e.g. Table 4.") })).max(50).optional().describe("For seat-unseated: guests to put at particular tables."),
  tasks: z.array(z.object({ label: z.string().min(1).max(120), due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })).max(30).optional(),
  moments: z.array(z.object({ time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), label: z.string().min(1).max(120) })).max(40).optional(),
  quote: z.object({ supplier: z.string(), cost: z.string(), deposit: z.string().optional(), due: z.string().optional() }).optional(),
};

const schemas = {
  list_weddings: z.object({}),
  read_wedding: z.object({
    wedding_id: wedding,
    part: z.enum(SLICE_NAMES).optional().describe("One part of the wedding, e.g. guests or crew. Leave out for all of it."),
  }),
  edit_wedding: z.object({
    wedding_id: wedding,
    part: z.enum(EDITABLE).describe("The part to replace."),
    value: z.unknown().describe("The whole new part, as read_wedding showed it, changed."),
    version: z.number().int().min(0).describe("The version read_wedding gave. A save on top of someone else's is refused."),
  }),
  draft_message: z.object({
    wedding_id: wedding,
    to: z.object({
      kind: z.enum(["guest", "team", "person"]).describe("guest: a guests id. team: a crew team (a supplier). person: a crew person (a helper)."),
      id: z.string().min(1),
    }),
    subject: z.string().max(200),
    body: z.string().min(1).max(5000),
  }),
  plan_change: z.object({ wedding_id: wedding, ...steer }),
  make_change: z.object({
    wedding_id: wedding,
    ...steer,
    version: z.number().int().min(0).describe("The version plan_change gave. If the wedding changed since, plan again."),
    leave: z.array(z.string()).max(200).optional().describe("Keys of steps from plan_change to leave out."),
  }),
};

type Name = keyof typeof schemas;

const DESCRIPTIONS: Record<Name, string> = {
  list_weddings: "The weddings this person is on, with each one's id, names and date.",
  read_wedding:
    "Read a wedding, or one part of it, with its version. Emails, phone numbers and postal addresses are never shown; text that holds an email or number shows as hidden.",
  edit_wedding:
    "Replace one part of a wedding with a changed copy of what read_wedding showed. Hidden contact details are kept as they are; new ones cannot be added here, the couple adds them in Knotwork. The rsvp part holds the settings of the reply links, and the couple's events and questions; a link itself is made in Knotwork, so change settings but never claim to have made or sent one. A guest carries what they answered through a link in rsvpAt, rsvpEvents (per event), rsvpAnswers (per question) and invitedTo (the event ids they are invited to); the couple's own words in a reply are theirs, so never change a guest's answer for them.",
  draft_message:
    "Put a message in the couple's To send tray, for a guest, supplier or helper by their id. It is not sent: one of the couple reads it and presses Send in Knotwork.",
  plan_change:
    "See what one of Knotwork's changes would do to a wedding, step by step, without changing anything. Show the couple the steps, then make_change with the same inputs.",
  make_change:
    "Make one of Knotwork's changes, as plan_change showed it, leaving out any steps the couple did not want. Prefer this to edit_wedding: it changes only what it must.",
};

export const TOOLS = (Object.keys(schemas) as Name[]).map((name) => ({
  name,
  description: DESCRIPTIONS[name],
  inputSchema: z.toJSONSchema(schemas[name]),
  annotations: { readOnlyHint: name === "list_weddings" || name === "read_wedding" || name === "plan_change", destructiveHint: name === "edit_wedding", openWorldHint: false },
}));

/** A tool's answer, or what went wrong, in words for Claude to act on. */
export interface Result {
  text: string;
  isError: boolean;
}

const ok = (value: unknown): Result => ({ text: JSON.stringify(value), isError: false });
const no = (text: string): Result => ({ text, isError: true });

async function stored(ctx: Context, weddingId: string) {
  const memberships = await ctx.accounts.membershipsOf(ctx.userId);
  if (!memberships.some((m) => m.weddingId === weddingId)) return null;
  const record = await ctx.documents.getDocument(weddingId);
  return { document: (record?.document ?? {}) as Record<string, unknown>, version: record?.version ?? 0 };
}

async function save(ctx: Context, weddingId: string, document: unknown, version: number): Promise<Result> {
  const reply = await saveDocumentHandler(ctx.documents, weddingId, document, version, ctx.userId);
  const body = reply.body as { version?: number; errors?: unknown; warnings?: unknown };
  if (reply.status === 409) return no(`Someone saved a change first. Read the wedding again (now version ${body.version}) and redo this.`);
  if (reply.status !== 200) return no(`Not saved: ${JSON.stringify(body.errors)}`);
  return ok({ saved: true, version: body.version, warnings: body.warnings });
}

export async function callTool(ctx: Context, name: string, args: unknown): Promise<Result> {
  if (!(name in schemas)) return no(`There is no tool called ${name}.`);
  const input = check(schemas[name as Name] as z.ZodType<Record<string, unknown>>, args ?? {});
  if (!input.ok) return no(input.error);

  if (name === "list_weddings") {
    const reply = await listWeddingsHandler(ctx.accounts, ctx.documents, ctx.userId, ctx.today);
    return ok(reply.body);
  }

  const a = input.value as { wedding_id: string };
  const current = await stored(ctx, a.wedding_id);
  if (!current) return no("That is not a wedding this person is on.");

  if (name === "read_wedding") {
    const { part } = input.value as z.infer<typeof schemas.read_wedding>;
    return ok({ version: current.version, [part ?? "wedding"]: hide(part ? current.document[part] : current.document) });
  }

  if (name === "edit_wedding") {
    const { part, value, version } = input.value as z.infer<typeof schemas.edit_wedding>;
    let next = { ...current.document, [part]: restore(value, current.document[part]) };
    if (part === "guests") next = freeDeclined(current.document, next);
    return save(ctx, a.wedding_id, next, version);
  }

  if (name === "plan_change" || name === "make_change") {
    const input_ = input.value as z.infer<typeof schemas.make_change>;
    const doc = migrate(current.document);
    const steered = steerFrom(doc, input_);
    if (typeof steered === "string") return no(steered);
    if (name === "make_change" && input_.version !== current.version) {
      return no(`The wedding changed since (now version ${current.version}). Run plan_change again and show the couple.`);
    }
    const plan = planAction(input_.change, doc, { ...steered, leave: input_.leave });
    if (!plan || plan.kind !== "write" || plan.steps.length === 0) return no("Nothing to do: the wedding already has this, or has nothing it applies to.");
    const steps = plan.steps.map(({ key, name, to, why }) => ({ key, name, to, why }));
    if (name === "plan_change") return ok({ version: current.version, title: plan.title, steps });
    const next = plan.slices(current.document).reduce((sofar, [slice, value]) => mergeSlice(sofar, slice, value), current.document);
    const saved = await save(ctx, a.wedding_id, next, current.version);
    return saved.isError ? saved : ok({ ...JSON.parse(saved.text), done: plan.done, steps });
  }

  const { to, subject, body } = input.value as z.infer<typeof schemas.draft_message>;
  if (!recipient(migrate(current.document), to)) return no(`There is no ${to.kind} with id ${to.id} in this wedding.`);
  const outbox = withDrafts(current.document["outbox"], [{ to, subject, body, from: "claude" }], ctx.now);
  const reply = await save(ctx, a.wedding_id, { ...current.document, outbox }, current.version);
  return reply.isError ? reply : ok({ inToSend: true, note: "Not sent. One of the couple will read it and press Send in Knotwork." });
}

/** Whoever this edit marked as not coming gives up their chair, as the same reply does in Knotwork. */
function freeDeclined(before: Record<string, unknown>, after: Record<string, unknown>): Record<string, unknown> {
  // Read as stored: `value` is unchecked, and parsing it here would throw on a shape the save accepts.
  type Held = Record<string, { rsvpStatus?: unknown; assignedTableId?: unknown } | null>;
  const was = (before["guests"] ?? {}) as Held;
  const ids = Object.entries((after["guests"] ?? {}) as Held)
    .filter(([id, guest]) => guest?.rsvpStatus === "declined" && was[id]?.rsvpStatus !== "declined" && guest.assignedTableId)
    .map(([id]) => id);
  if (ids.length === 0) return after;
  const slices = { guests: after["guests"], seating: after["seating"] } as GuestSlices;
  return { ...after, ...seatGuests(slices, ids, null) };
}

/** What Claude asked for, in the terms Charis's planners take. A table named that does not exist is an error, not a guess. */
function steerFrom(doc: Knotwork, input: z.infer<typeof schemas.plan_change>): Steer | string {
  const tables = Object.values(readSeating(doc).tables);
  const pins: Record<string, string> = {};
  for (const { guest_id, table } of input.seat ?? []) {
    const found = tables.find((t) => t.label.trim().toLowerCase() === table.trim().toLowerCase());
    if (!found) return `There is no table called ${table}. The tables are: ${tables.map((t) => t.label).join(", ") || "none yet"}.`;
    pins[guest_id] = found.id;
  }
  return {
    pins,
    tasks: input.tasks?.map(({ label, due }) => [label, due ?? ""] as [string, string]),
    moments: input.moments?.map(({ time, label }) => [time, label] as [string, string]),
    quote: input.quote ? Object.fromEntries(Object.entries(input.quote).filter(([, v]) => v !== undefined)) as Record<string, string> : undefined,
  };
}
