import type { Knotwork } from "@jfrusher/knotwork";
import { isComing, readGuests, readSeating } from "@/lib/model/slices";
import { readSeatingBrief, type NewRule, type SeatingBrief } from "./brief";
import { dining } from "@/lib/rsvp/dining";

export interface Question {
  id: string;
  ask: string;
  choices: Array<{ id: string; label: string }>;
  /** What else the couple must pick for a choice that makes a rule. */
  pick?: "guests" | "zone-and-guests";
}

/** The questions Charis asks, in order. The choice that names no one is the "no" of each. */
export const QUESTIONS: Question[] = [
  {
    id: "kids",
    ask: "Where should the children sit?",
    choices: [
      { id: "with-parents", label: "With their parents" },
      { id: "kids-table", label: "At a kids' table" },
      { id: "either", label: "Whatever works best" },
    ],
  },
  {
    id: "sides",
    ask: "Should the two sides of the family mix, or sit apart?",
    choices: [
      { id: "mix", label: "Mix them" },
      { id: "keep", label: "Keep each side together" },
    ],
  },
  {
    id: "emphasis",
    ask: "When I have to compromise, what matters most?",
    choices: [
      { id: "families-tight", label: "Families stay together" },
      { id: "mix-sides", label: "Everyone gets to know someone new" },
      { id: "even-tables", label: "Tables evenly filled" },
    ],
  },
  {
    id: "topTable",
    ask: "Is there anyone who must sit at the top table?",
    choices: [
      { id: "yes", label: "Yes, let me pick" },
      { id: "no", label: "No one in particular" },
    ],
    pick: "guests",
  },
  {
    id: "access",
    ask: "Does anyone need to sit near something, like a door, the toilets or the dance floor?",
    choices: [
      { id: "yes", label: "Yes, let me pick" },
      { id: "no", label: "No one" },
    ],
    pick: "zone-and-guests",
  },
  {
    id: "band",
    ask: "Does anyone need to be kept away from the band or speakers?",
    choices: [
      { id: "yes", label: "Yes, let me pick" },
      { id: "no", label: "No one" },
    ],
    pick: "zone-and-guests",
  },
];

/** The rules a choice makes. Throws when a choice that needs guests (or a zone) is given none. */
export function rulesFor(question: Question, choice: string, picked: { guestIds?: string[]; zoneId?: string }): NewRule[] {
  if (!question.choices.some((c) => c.id === choice)) throw new Error(`"${choice}" is not a choice for the ${question.id} question.`);
  if (question.id === "kids") return [{ kind: "kids", mode: choice as "with-parents" | "kids-table" | "either" }];
  if (question.id === "sides") return [{ kind: "sides", mode: choice as "mix" | "keep" }];
  if (question.id === "emphasis" || choice === "no") return [];
  const guestIds = picked.guestIds ?? [];
  if (guestIds.length === 0) throw new Error(`Pick at least one guest for the ${question.id} question.`);
  if (question.id === "topTable") return [{ kind: "topTable", guestIds }];
  if (!picked.zoneId) throw new Error(`Pick a zone for the ${question.id} question.`);
  return [{ kind: question.id === "access" ? "nearZone" : "awayFromZone", zoneId: picked.zoneId, guestIds }];
}

/** The first question the couple has not answered. */
export function nextQuestion(brief: SeatingBrief): Question | null {
  return QUESTIONS.find((q) => brief.answers[q.id] === undefined) ?? null;
}

/** Worth offering the questions: there are tables, guests coming, and something left to ask. */
export function wantsInterview(doc: Knotwork): boolean {
  return Object.keys(readSeating(doc).tables).length > 0 && dining(doc).length > 0 && !readSeatingBrief(doc).skipped && nextQuestion(readSeatingBrief(doc)) !== null;
}
