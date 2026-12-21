import { z } from "zod";

/** What a rating can be about. The labels are what the box shows. */
export const TOPICS = {
  overview: "Overview",
  seating: "Seating",
  timeline: "Timeline",
  stationery: "Stationery",
  delegation: "Delegation",
  charis: "Charis",
  problem: "Something went wrong",
  other: "Something else",
} as const;

export const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  topic: z.enum(Object.keys(TOPICS) as [keyof typeof TOPICS, ...(keyof typeof TOPICS)[]]),
  message: z.string().trim().max(2000),
  page: z.string().max(200),
});

export type Feedback = z.infer<typeof feedbackSchema>;
