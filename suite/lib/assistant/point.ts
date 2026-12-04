import type { Knotwork } from "@jfrusher/knotwork";
import { hhmm } from "@/lib/dates";
import { dayPlaces, readCrew, readSeating, readTimeline } from "@/lib/model/slices";
import type { AssistantContext } from "./context";
import { redact } from "./mentions";

/**
 * Point and ask: the person points at something in the app, and "this" in
 * their question means it. Marked in the page as `data-charis="table:<id>"`;
 * sent to her as its code or its label, like everything else, never a name.
 */
export type Pointed = { kind: "guest" | "table" | "job" | "block"; id: string };

export function pointedAt(mark: string | null | undefined): Pointed | null {
  const match = /^(guest|table|job|block):(.+)$/.exec(mark ?? "");
  return match ? { kind: match[1] as Pointed["kind"], id: match[2]! } : null;
}

export interface About {
  /** What it is, for the questions to offer. A job with no time on the day is a task. */
  kind: "guest" | "table" | "task" | "job" | "block";
  /** As the person sees it. */
  shown: string;
  /** As it goes to her: a code, or a label with any names in it as codes. */
  sent: string;
}

export function aboutOf(doc: Knotwork, context: Pick<AssistantContext, "ids" | "names" | "people">, pointed: Pointed): About | null {
  const clean = (text: string) => redact(text, context.people);
  if (pointed.kind === "guest") {
    const code = Object.keys(context.ids).find((key) => context.ids[key] === pointed.id);
    return code ? { kind: "guest", shown: context.names[code]!, sent: code } : null;
  }
  if (pointed.kind === "table") {
    const table = readSeating(doc).tables[pointed.id];
    return table ? { kind: "table", shown: table.label, sent: clean(table.label) } : null;
  }
  if (pointed.kind === "job") {
    const job = readCrew(doc).jobs.find((j) => j.id === pointed.id);
    if (!job) return null;
    return job.blockId === null
      ? { kind: "task", shown: job.label, sent: `the task "${clean(job.label)}"` }
      : { kind: "job", shown: job.label, sent: `the job "${clean(job.label)}" on the day` };
  }
  const block = readTimeline(doc).blocks.find((b) => b.id === pointed.id);
  if (!block) return null;
  // With its time, as the day goes to her: two blocks can share a label.
  const place = dayPlaces(doc).get(block.id);
  return { kind: "block", shown: block.label, sent: `"${clean(block.label)}"${place ? ` at ${hhmm(place.startMin)}` : ""} on the day` };
}

/** What to ask about each, a tap away. */
export const QUESTIONS: Record<About["kind"], string[]> = {
  guest: ["Who should they sit with?", "Are they coming, and what do they eat?", "Who do they know here?"],
  table: ["Who's sitting here?", "Does everyone here know someone?", "Who else would fit in here?"],
  task: ["How do I get this done?", "When should this be done by?", "Break this into steps"],
  job: ["Who could do this?", "When is this on the day?", "What does this involve?"],
  block: ["What happens here, and who's on it?", "What comes before and after?", "Is anything missing here?"],
};

/** The question as it goes to her, with what "this" is. */
export const aboutQuestion = (about: About, question: string) => `About ${about.sent}: ${question}`;
