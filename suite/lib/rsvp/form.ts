import type { Knotwork } from "@jfrusher/knotwork";
import { sideLabel } from "@/lib/model/partners";
import { guestName, readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import { readEvents, readQuestions, readSecret, type RsvpEvent, type RsvpLinkSettings, type RsvpQuestion } from "./settings";

/**
 * What an RSVP link's form shows a guest, sealed under the link's key.
 *
 * Built field by field. A named list holds each person's name and an opaque
 * answer key, nothing else: no email, no reply, no table, no dietary need. The
 * key is a hash of the link's own key and the guest's id, so one guest is one
 * row on the server and the server cannot tell whose it is.
 */
export interface RsvpForm {
  v: 1;
  linkId: string;
  names: string;
  date: string;
  venue: string;
  intro: string;
  mode: RsvpLinkSettings["mode"];
  fields: RsvpLinkSettings["fields"];
  plusOnes: RsvpLinkSettings["plusOnes"];
  adultsOnly: boolean;
  closesAt: string | null;
  acceptsLate: boolean;
  /** The couple's events. Empty: the whole day, one question. */
  events: Array<{ id: string; name: string; when: string }>;
  /** The couple's questions. `everyone`: asked of anyone, including a name not on the list. The group a choice leads to is never sent. */
  questions: Array<Pick<RsvpQuestion, "id" | "text" | "help" | "type" | "options" | "required" | "showIf"> & { everyone: boolean }>;
  /** Empty when the link is open to anyone. `events` is the ids this person is invited to, `questions` the ones asked of them; absent is all. */
  people: Array<{ name: string; key: string; household?: string; events?: string[]; questions?: string[]; plusOnes?: number; hint?: string }>;
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 128 bits, base64url: the same guest has the same key on every link of the wedding, made from the wedding's RSVP secret. */
export async function responseKey(secret: string, guestId: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${secret}:${guestId}`));
  return base64Url(new Uint8Array(digest).slice(0, 16));
}

/** Whether a guest falls under a scope: everyone, a side, a group, a subgroup or a household. */
function matches(guest: Guest, scope: RsvpLinkSettings["scope"]): boolean {
  switch (scope.kind) {
    case "all":
      return true;
    case "side":
      return guest.side === scope.side || guest.side === "both";
    case "group":
      return guest.groupId === scope.id;
    case "subgroup":
      return guest.subgroupId === scope.id;
    case "household":
      return guest.familyId === scope.id;
  }
}

/** Whether a guest is one this link is for. Plus-ones answer through their host. */
export const inScope = (guest: Guest, scope: RsvpLinkSettings["scope"]) => !guest.plusOneOf && matches(guest, scope);

/** The events a guest is invited to: the ones ticked on them, else each event's own default. */
export function invitedEvents(guest: Guest, events: RsvpEvent[]): RsvpEvent[] {
  return guest.invitedTo?.length ? events.filter((e) => guest.invitedTo?.includes(e.id)) : events.filter((e) => matches(guest, e.invited));
}

/** Whether a question is asked of this guest. */
function asked(guest: Guest, q: RsvpQuestion, events: RsvpEvent[]): boolean {
  return q.for.kind === "event" ? invitedEvents(guest, events).some((e) => e.id === (q.for as { id: string }).id) : matches(guest, q.for);
}

export async function rsvpForm(doc: Knotwork, link: RsvpLinkSettings): Promise<RsvpForm> {
  const secret = readSecret(doc);
  if (!secret) throw new Error("This wedding has no RSVP secret yet. Make the link again from Ask guests to reply.");
  const events = readEvents(doc);
  const questions = readQuestions(doc);
  const everyone = Object.values(readGuests(doc));
  const listed = link.mode === "open" ? [] : everyone.filter((guest) => inScope(guest, link.scope) && guestName(guest)).sort((a, b) => guestName(a).localeCompare(guestName(b)));
  const count = new Map<string, number>();
  for (const guest of listed) count.set(guestName(guest).toLowerCase(), (count.get(guestName(guest).toLowerCase()) ?? 0) + 1);
  /** Two people with one name are told apart by who they are with, else by whose side they are on. */
  const hint = (guest: Guest): string => {
    if ((count.get(guestName(guest).toLowerCase()) ?? 0) < 2) return "";
    // Only people this link lists: a household member it is not for must not be named to someone it is for.
    const others = guest.familyId ? listed.filter((g) => g.familyId === guest.familyId && g.id !== guest.id).map((g) => g.firstName) : [];
    return others.length ? `with ${others.join(" and ")}` : sideLabel(guest.side, doc.event);
  };
  const people = await Promise.all(
    listed.map(async (guest) => ({
      name: guestName(guest),
      ...(hint(guest) ? { hint: hint(guest) } : {}),
      key: await responseKey(secret, guest.id),
      ...(guest.familyId ? { household: guest.familyId } : {}),
      ...(guest.plusOneAllowed !== undefined ? { plusOnes: guest.plusOneAllowed } : {}),
      ...(events.length ? { events: invitedEvents(guest, events).map((e) => e.id) } : {}),
      ...(questions.length ? { questions: questions.filter((q) => asked(guest, q, events)).map((q) => q.id) } : {}),
    })),
  );
  return {
    v: 1,
    linkId: link.id,
    names: doc.event.coupleNames,
    date: doc.event.date,
    venue: doc.event.venueName,
    intro: link.intro,
    mode: link.mode,
    fields: link.fields,
    plusOnes: link.plusOnes,
    adultsOnly: link.adultsOnly,
    closesAt: link.closesAt,
    acceptsLate: link.acceptsLate,
    events: events.map((e) => ({ id: e.id, name: e.name, when: e.when })),
    questions: questions.map(({ id, text, help, type, options, required, showIf, for: target }) => ({ id, text, help, type, options, required, showIf, everyone: target.kind === "all" })),
    people,
  };
}
