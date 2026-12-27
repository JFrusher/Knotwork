import type { Knotwork } from "@jfrusher/knotwork";
import { z } from "zod";
import { cached } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";

/**
 * How the couple asked guests to reply, in the wedding file's `rsvp` slice:
 * one entry per RSVP link, saying who it is for and what it asks.
 *
 * Settings only. A link's token and key live with the link on the server, and
 * a guest's answer is applied to `guests`, never kept here. The slice is loose,
 * as the others are: what a file holds is read as far as it makes sense, and a
 * link entry that does not is left out of what is shown, never thrown at.
 *
 * Two fields are never defaulted: who a link is for (`scope`) and when it
 * closes (`closesAt`). A bad value there would widen the link to everyone or
 * reopen a closed one, so such a link is left out instead.
 * Events and questions sit beside the links, for every link to share.
 */
export const LINK_MODES = ["named", "open", "named-or-ask"] as const;
export const APPLY_MODES = ["straight", "check"] as const;
export const NAMED_PLUS_ONES = ["required", "optional", "later"] as const;

const side = z.enum(["a", "b", "both", ""]);

/** Who a link is for: everyone, a side, a group, a subgroup, or one household. */
const scope = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("all") }),
  z.strictObject({ kind: z.literal("side"), side: z.enum(["a", "b"]) }),
  z.strictObject({ kind: z.enum(["group", "subgroup", "household"]), id: z.string().min(1) }),
]);

const linkSchema = z.looseObject({
  id: z.string().min(1).max(100),
  name: z.string().catch(""),
  scope,
  /** A named list, or open to anyone with the link, or named with a way to ask to be added. */
  mode: z.enum(LINK_MODES).catch("named"),
  /** Whether answers go into Guests as they arrive, or wait for the couple to check them. */
  apply: z.enum(APPLY_MODES).catch("check"),
  /** What anyone arriving through this link is given, when the couple has not placed them already. */
  preset: z
    .looseObject({
      side: side.catch(""),
      groupId: z.string().nullable().catch(null),
      subgroupId: z.string().nullable().catch(null),
      tags: z.array(z.string()).catch([]),
    })
    .catch({ side: "", groupId: null, subgroupId: null, tags: [] }),
  /** The reply-by moment, or null for none. */
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  /** After `closesAt`: refuse answers, or accept them marked late. */
  acceptsLate: z.boolean().catch(false),
  intro: z.string().catch(""),
  fields: z
    .looseObject({
      diet: z.boolean().catch(true),
      entree: z.boolean().catch(false),
      access: z.boolean().catch(false),
      song: z.boolean().catch(false),
      message: z.boolean().catch(true),
      /** A "can't say yet" button: replied, still pending. */
      cantSay: z.boolean().catch(true),
      /** Where to post things: off until the couple ask for it. */
      address: z.boolean().catch(false),
    })
    .catch({ diet: true, entree: false, access: false, song: false, message: true, cantSay: true, address: false }),
  plusOnes: z
    .looseObject({
      /** How many each guest may bring, unless the guest says otherwise. */
      allowed: z.number().int().min(0).max(10).catch(0),
      named: z.enum(NAMED_PLUS_ONES).catch("later"),
    })
    .catch({ allowed: 0, named: "later" }),
  /** No child slots, and a plus-one is an adult guest. */
  adultsOnly: z.boolean().catch(false),
});

/** A part of the day guests are invited to separately. Who is invited is a default; a guest's own `invitedTo` wins. */
const eventSchema = z.looseObject({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(80),
  /** Time and place in the couple's words: "2pm, St Mary's". */
  when: z.string().max(200).catch(""),
  invited: scope.catch({ kind: "all" }),
  /** Whether those at it sit down to eat. A guest invited only to parts without is an evening guest. */
  meal: z.boolean().catch(true),
});

export type RsvpEvent = z.infer<typeof eventSchema>;

export const QUESTION_TYPES = ["text", "long", "yesno", "one", "many"] as const;
export const MAX_QUESTIONS = 10;

/** One of the couple's own questions. Its id never changes, so answers already given stay with it. */
const questionSchema = z.looseObject({
  id: z.string().min(1).max(100),
  text: z.string().trim().min(1).max(200),
  help: z.string().max(300).catch(""),
  type: z.enum(QUESTION_TYPES).catch("text"),
  /** The choices of "pick one" and "pick many". */
  options: z.array(z.string().trim().min(1).max(100)).max(12).catch([]),
  required: z.boolean().catch(false),
  /** Asked of everyone, one side, a group or a subgroup, or the guests invited to one event. */
  for: z.union([scope, z.strictObject({ kind: z.literal("event"), id: z.string().min(1) })]).catch({ kind: "all" }),
  /** Shown only when an earlier question was answered this way. One level, no chains. */
  showIf: z.strictObject({ questionId: z.string().min(1), equals: z.string() }).nullable().catch(null),
  /** For "How do you know us?": a choice puts a guest not yet in a group into this one. */
  groups: z.record(z.string(), z.string().min(1)).catch({}),
});

export type RsvpQuestion = z.infer<typeof questionSchema>;
export type RsvpLinkSettings = z.infer<typeof linkSchema>;
export interface RsvpSettings {
  links: Record<string, RsvpLinkSettings>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A new link: asks about diet and a message, no plus-ones, answers wait to be checked. */
export function newLink(id: string): RsvpLinkSettings {
  return linkSchema.parse({ id, scope: { kind: "all" }, closesAt: null });
}

export function readRsvp(doc: Knotwork): RsvpSettings {
  return cached(doc, "rsvp", () => {
    const raw = isRecord(doc.rsvp) && isRecord(doc.rsvp["links"]) ? doc.rsvp["links"] : {};
    // `fromEntries`, not assignment: a key called `__proto__` is an entry, not a prototype.
    const links = Object.fromEntries(
      Object.entries(raw).flatMap(([key, entry]) => {
        const parsed = linkSchema.safeParse(isRecord(entry) ? { ...entry, id: key } : null);
        return parsed.success ? [[key, parsed.data] as const] : [];
      }),
    );
    return { links };
  });
}

/** The slice with one link set. Everything else in it, known or not, is copied as it was. */
export function withLink(slice: unknown, link: RsvpLinkSettings): Record<string, unknown> {
  const raw = isRecord(slice) ? slice : {};
  const links = isRecord(raw["links"]) ? raw["links"] : {};
  return { ...raw, links: { ...links, [link.id]: link } };
}

/**
 * What a guest's answer key is made from, one per wedding. Every link names a
 * guest by the same key, so a guest who answers through two links is one answer,
 * the last. It never leaves the couple's document: the guest page holds only the
 * keys made from it.
 */
export function readSecret(doc: Knotwork): string | null {
  const secret = isRecord(doc.rsvp) ? doc.rsvp["secret"] : null;
  return typeof secret === "string" && secret.length >= 16 ? secret : null;
}

/** The slice with its secret, made if it had none. Everything else in it is copied as it was. */
export function withSecret(slice: unknown): Record<string, unknown> {
  const raw = isRecord(slice) ? slice : {};
  return typeof raw["secret"] === "string" && raw["secret"].length >= 16 ? raw : { ...raw, secret: `${crypto.randomUUID()}${crypto.randomUUID()}` };
}

/** The slice without one link. Everything else in it is copied as it was. */
export function withoutLink(slice: unknown, id: string): Record<string, unknown> {
  const raw = isRecord(slice) ? slice : {};
  const links = isRecord(raw["links"]) ? raw["links"] : {};
  return { ...raw, links: Object.fromEntries(Object.entries(links).filter(([key]) => key !== id)) };
}

/** The couple's events, in the order they set them. Empty means the whole day, asked as one question. */
export function readEvents(doc: Knotwork): RsvpEvent[] {
  const raw = isRecord(doc.rsvp) && Array.isArray(doc.rsvp["events"]) ? doc.rsvp["events"] : [];
  return raw.flatMap((entry) => {
    const parsed = eventSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Why the couple's events and questions, as typed, would not all be kept when saved; null when they would. */
export function draftProblem(events: RsvpEvent[], questions: RsvpQuestion[]): string | null {
  const event = events.find((e) => !eventSchema.safeParse(e).success);
  if (event) return "A part of the day has a name longer than 80 characters, or none.";
  const question = questions.find((q) => !questionSchema.safeParse(q).success);
  if (question) return "A question is longer than 200 characters, has no words, or has a choice longer than 100 characters.";
  if (questions.length > MAX_QUESTIONS) return `Ask at most ${MAX_QUESTIONS} questions.`;
  return null;
}

/** The slice with the events set. Everything else in it, known or not, is copied as it was. */
export function withEvents(slice: unknown, events: RsvpEvent[]): Record<string, unknown> {
  return { ...(isRecord(slice) ? slice : {}), events };
}

/** The couple's questions, in order. Past the tenth they are not asked. */
export function readQuestions(doc: Knotwork): RsvpQuestion[] {
  const raw = isRecord(doc.rsvp) && Array.isArray(doc.rsvp["questions"]) ? doc.rsvp["questions"] : [];
  return raw
    .flatMap((entry) => {
      const parsed = questionSchema.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    })
    .slice(0, MAX_QUESTIONS);
}

/** The slice with the questions set. Everything else in it is copied as it was. */
export function withQuestions(slice: unknown, questions: RsvpQuestion[]): Record<string, unknown> {
  return { ...(isRecord(slice) ? slice : {}), questions };
}

/** What a guest answered through the reply link, in the couple's words: one line per event and per question still asked. */
export function repliesOf(doc: Knotwork, guest: Pick<Guest, "rsvpEvents" | "rsvpAnswers">): string[] {
  const said = { yes: "coming", no: "not coming", maybe: "not sure yet" } as const;
  const events = readEvents(doc).flatMap((event) => (guest.rsvpEvents?.[event.id] ? [`${event.name}: ${said[guest.rsvpEvents[event.id]!]}`] : []));
  const questions = readQuestions(doc).flatMap((q) => {
    const answer = guest.rsvpAnswers?.[q.id];
    return answer === undefined ? [] : [`${q.text}: ${Array.isArray(answer) ? answer.join(", ") : answer}`];
  });
  return [...events, ...questions];
}
