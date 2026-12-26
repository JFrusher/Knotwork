import { z } from "zod";

/**
 * What crosses between the couple's browser and a guest's, both sealed under
 * the link's key. Each side parses what it opens: a sealed value is still
 * input, and a link opened in an old tab may hold an older shape.
 */
export const ANSWER_STATUS = ["yes", "no", "maybe"] as const;

export const answerSchema = z.strictObject({
  v: z.literal(1),
  name: z.string().trim().min(1).max(120),
  status: z.enum(ANSWER_STATUS),
  diet: z.string().trim().max(500).optional(),
  message: z.string().trim().max(1000).optional(),
  address: z.string().trim().max(500).optional(),
  plusOnes: z.array(z.strictObject({ name: z.string().trim().min(1).max(120), diet: z.string().trim().max(500).optional() })).max(10).optional(),
  /** Per event, by event id, when the couple set events and this person is invited to more than one. `status` is then what they add up to. */
  events: z.record(z.string().max(100), z.enum(ANSWER_STATUS)).optional(),
  /** Answers to the couple's own questions, by question id. */
  answers: z.record(z.string().max(100), z.union([z.string().max(1000), z.array(z.string().max(200)).max(12)])).optional(),
  /** Someone not on the list who asked to be added. */
  asked: z.boolean().optional(),
  /** When the guest pressed Send, in their clock. */
  at: z.iso.datetime({ offset: true }),
});
/** What several events add up to: coming to any is coming, no to all is no, else not sure yet. */
export function overall(events: Record<string, (typeof ANSWER_STATUS)[number]>): (typeof ANSWER_STATUS)[number] {
  const said = Object.values(events);
  return said.includes("yes") ? "yes" : said.every((v) => v === "no") ? "no" : "maybe";
}
export type RsvpAnswer = z.infer<typeof answerSchema>;

export const formSchema = z.object({
  v: z.literal(1),
  linkId: z.string(),
  names: z.string(),
  date: z.string(),
  venue: z.string(),
  intro: z.string(),
  mode: z.enum(["named", "open", "named-or-ask"]),
  fields: z.object({ diet: z.boolean(), message: z.boolean(), cantSay: z.boolean(), address: z.boolean().optional() }).loose(),
  plusOnes: z.object({ allowed: z.number().int().min(0).max(10) }).loose(),
  adultsOnly: z.boolean(),
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  acceptsLate: z.boolean(),
  events: z.array(z.strictObject({ id: z.string(), name: z.string(), when: z.string() })).default([]),
  questions: z
    .array(
      z.strictObject({
        id: z.string(),
        text: z.string(),
        help: z.string(),
        type: z.enum(["text", "long", "yesno", "one", "many"]),
        options: z.array(z.string()),
        required: z.boolean(),
        showIf: z.strictObject({ questionId: z.string(), equals: z.string() }).nullable(),
        everyone: z.boolean(),
      }),
    )
    .default([]),
  people: z.array(z.strictObject({ name: z.string(), key: z.string().min(1).max(100), household: z.string().optional(), plusOnes: z.number().int().min(0).max(10).optional(), hint: z.string().optional(), events: z.array(z.string()).optional(), questions: z.array(z.string()).optional() })),
});
export type RsvpFormView = z.infer<typeof formSchema>;
