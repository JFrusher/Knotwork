import { z } from "zod";
import { migrate, SLICE_NAMES } from "@jfrusher/knotwork";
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

/** Slices Claude may replace. `day` is worked out from the others; the tray only takes drafts. */
const EDITABLE = SLICE_NAMES.filter((slice) => slice !== "day" && slice !== "outbox") as [string, ...string[]];

const wedding = z.string().uuid().describe("A wedding id from list_weddings.");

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
};

type Name = keyof typeof schemas;

const DESCRIPTIONS: Record<Name, string> = {
  list_weddings: "The weddings this person is on, with each one's id, names and date.",
  read_wedding:
    "Read a wedding, or one part of it, with its version. Emails and phone numbers are never shown; text that holds one shows as hidden.",
  edit_wedding:
    "Replace one part of a wedding with a changed copy of what read_wedding showed. Hidden contact details are kept as they are; new ones cannot be added here, the couple adds them in Knotwork.",
  draft_message:
    "Put a message in the couple's To send tray, for a guest, supplier or helper by their id. It is not sent: one of the couple reads it and presses Send in Knotwork.",
};

export const TOOLS = (Object.keys(schemas) as Name[]).map((name) => ({
  name,
  description: DESCRIPTIONS[name],
  inputSchema: z.toJSONSchema(schemas[name]),
  annotations: { readOnlyHint: name === "list_weddings" || name === "read_wedding", destructiveHint: name === "edit_wedding", openWorldHint: false },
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
    const next = { ...current.document, [part]: restore(value, current.document[part]) };
    return save(ctx, a.wedding_id, next, version);
  }

  const { to, subject, body } = input.value as z.infer<typeof schemas.draft_message>;
  if (!recipient(migrate(current.document), to)) return no(`There is no ${to.kind} with id ${to.id} in this wedding.`);
  const outbox = withDrafts(current.document["outbox"], [{ to, subject, body, from: "claude" }], ctx.now);
  const reply = await save(ctx, a.wedding_id, { ...current.document, outbox }, current.version);
  return reply.isError ? reply : ok({ inToSend: true, note: "Not sent. One of the couple will read it and press Send in Knotwork." });
}
