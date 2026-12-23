import { reportError } from "@/lib/sentry/report";
import type { z } from "zod";
import type { Knotwork } from "@jfrusher/knotwork";
import type { GuestSlices } from "@/lib/guests/edit";
import { importShareKey, unseal } from "@/lib/share/crypto";
import { confirmSaved, useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { answerSchema } from "./answer";
import { applyItem, guestsByKey, sortAnswers, type Item, type Opened } from "./apply";
import { useRsvpLinks } from "./links";
import { readEvents, readQuestions, readRsvp } from "./settings";
import type { RsvpLink, SealedAnswer } from "./store";

/** Only what names an answer: the server refuses a request that carries anything more. */
const named = (answers: Array<{ responseKey: string; submittedAt: string }>) => answers.map(({ responseKey, submittedAt }) => ({ responseKey, submittedAt }));

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Keeps answers to questions and events the couple actually has: whoever holds a link can seal anything. */
function onlyAsked(answer: z.infer<typeof answerSchema>, doc: Knotwork): z.infer<typeof answerSchema> {
  const questions = new Set(readQuestions(doc).map((q) => q.id));
  const events = new Set(readEvents(doc).map((e) => e.id));
  const keep = <T>(record: Record<string, T> | undefined, known: Set<string>) =>
    record && Object.fromEntries(Object.entries(record).filter(([id]) => known.has(id)));
  return { ...answer, ...(answer.answers && { answers: keep(answer.answers, questions)! }), ...(answer.events && { events: keep(answer.events, events)! }) };
}

/** The answers not yet in the guest list, opened with each link's key. One that will not open is counted, never skipped quietly. */
export async function openAnswers(doc: Knotwork, links: RsvpLink[], answers: SealedAnswer[]): Promise<{ items: Item[]; unreadable: Array<{ responseKey: string; submittedAt: string }> }> {
  const keyOf = new Map(links.map((link) => [link.linkId, link.key]));
  const crypto = new Map<string, CryptoKey>();
  const opened: Opened[] = [];
  const unreadable: Array<{ responseKey: string; submittedAt: string }> = [];
  for (const sealed of answers.filter((a) => a.appliedAt === null)) {
    try {
      const linkKey = keyOf.get(sealed.linkId);
      if (!linkKey) throw new Error("its link is gone");
      if (!crypto.has(linkKey)) crypto.set(linkKey, await importShareKey(linkKey));
      const answer = onlyAsked(answerSchema.parse(await unseal(crypto.get(linkKey)!, sealed)), doc);
      opened.push({ responseKey: sealed.responseKey, linkId: sealed.linkId, submittedAt: sealed.submittedAt, late: sealed.late, replaced: sealed.previous.length > 0, answer });
    } catch (cause) {
      reportError(cause, "opening a reply");
      unreadable.push({ responseKey: sealed.responseKey, submittedAt: sealed.submittedAt });
    }
  }
  const byKey = await guestsByKey(doc);
  const settings = readRsvp(doc).links;
  return { items: sortAnswers(opened, () => byKey, (id) => settings[id]), unreadable };
}

async function send(method: "PATCH" | "DELETE", body: unknown): Promise<void> {
  const response = await fetch("/api/rsvp/answers", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "The answers could not be updated.");
}

/** Put these answers in the guest list as one undoable change, then mark them so no other device does it again. */
export async function acceptAnswers(items: Item[]): Promise<void> {
  const { weddingId, raw, doc, setSlices } = useKnotworkStore.getState();
  if (!weddingId || items.length === 0) return;
  const settings = readRsvp(doc).links;
  const questions = readQuestions(doc);
  let slices: GuestSlices = { guests: isRecord(raw["guests"]) ? raw["guests"] : {}, seating: isRecord(raw["seating"]) ? raw["seating"] : {} };
  for (const item of items) slices = applyItem(slices, item, settings[item.linkId], questions);
  setSlices(
    [
      ["guests", slices.guests],
      ["seating", slices.seating],
    ],
    { label: items.length === 1 ? "RSVP answer" : `${items.length} RSVP answers` },
  );
  // Marked applied only once the edit is kept: an answer the server has been told is in, whose edit was lost, would never come back.
  await confirmSaved();
  await send("PATCH", { weddingId, answers: named(items) });
  await useRsvpLinks.getState().load(weddingId);
}

/** Delete answers the couple does not want. */
export async function discardAnswers(answers: Array<{ responseKey: string; submittedAt: string }>): Promise<void> {
  const { weddingId } = useKnotworkStore.getState();
  if (!weddingId || answers.length === 0) return;
  await send("DELETE", { weddingId, answers: named(answers) });
  await useRsvpLinks.getState().load(weddingId);
}
