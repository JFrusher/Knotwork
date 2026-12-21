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
  plusOnes: z.array(z.strictObject({ name: z.string().trim().min(1).max(120), diet: z.string().trim().max(500).optional() })).max(10).optional(),
  /** Someone not on the list who asked to be added. */
  asked: z.boolean().optional(),
  /** When the guest pressed Send, in their clock. */
  at: z.iso.datetime({ offset: true }),
});
export type RsvpAnswer = z.infer<typeof answerSchema>;

export const formSchema = z.object({
  v: z.literal(1),
  linkId: z.string(),
  names: z.string(),
  date: z.string(),
  venue: z.string(),
  intro: z.string(),
  mode: z.enum(["named", "open", "named-or-ask"]),
  fields: z.object({ diet: z.boolean(), message: z.boolean(), cantSay: z.boolean() }).loose(),
  plusOnes: z.object({ allowed: z.number().int().min(0).max(10) }).loose(),
  adultsOnly: z.boolean(),
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  acceptsLate: z.boolean(),
  people: z.array(z.strictObject({ name: z.string(), key: z.string().min(1).max(100) })),
});
export type RsvpFormView = z.infer<typeof formSchema>;
