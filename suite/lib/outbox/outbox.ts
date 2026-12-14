import type { Knotwork } from "@jfrusher/knotwork";
import { newId } from "@/lib/model/ids";
import { guestName, personName, readCrew, readGuests } from "@/lib/model/slices";
import { message, type Reach } from "@/lib/assistant/reach";

/**
 * Messages waiting for the couple to send, kept in the wedding's `outbox`
 * slice so both of them see the same tray on every device.
 *
 * Anyone may put a message here: either of the couple, Charis, or Claude
 * through the connector. Nothing here is ever sent without one of the couple
 * pressing Send. A message names who it is for by their place in the wedding
 * (a supplier, a helper, a guest), never by address: the address is looked up
 * on the device at the moment of sending, so it is never in a draft.
 */
export type Kind = "team" | "person" | "guest";
export type From = "you" | "charis" | "claude";

export interface Outgoing {
  id: string;
  to: { kind: Kind; id: string };
  subject: string;
  body: string;
  from: From;
  addedAt: string;
  /** When it was marked sent; absent while it waits. Sent messages stay in the slice as the archive. */
  sentAt?: string;
}

export type Draft = Omit<Outgoing, "id" | "addedAt">;

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const KINDS: readonly string[] = ["team", "person", "guest"];
const FROM: readonly string[] = ["you", "charis", "claude"];

function asOutgoing(raw: Raw): Outgoing | null {
  const to = raw["to"];
  if (typeof raw["id"] !== "string" || !isRecord(to) || !KINDS.includes(to["kind"] as string) || typeof to["id"] !== "string") return null;
  if (typeof raw["subject"] !== "string" || typeof raw["body"] !== "string" || typeof raw["addedAt"] !== "string") return null;
  return {
    id: raw["id"],
    to: { kind: to["kind"] as Kind, id: to["id"] },
    subject: raw["subject"],
    body: raw["body"],
    from: FROM.includes(raw["from"] as string) ? (raw["from"] as From) : "you",
    addedAt: raw["addedAt"],
    ...(typeof raw["sentAt"] === "string" ? { sentAt: raw["sentAt"] } : {}),
  };
}

function readAll(doc: Knotwork): Outgoing[] {
  const messages = (doc.outbox as Raw)["messages"];
  return Array.isArray(messages) ? messages.filter(isRecord).flatMap((m) => asOutgoing(m) ?? []) : [];
}

/** Messages still waiting to be sent. */
export const readOutbox = (doc: Knotwork): Outgoing[] => readAll(doc).filter((m) => !m.sentAt);

/** Messages marked sent, newest first: the archive. */
export const readSent = (doc: Knotwork): Outgoing[] =>
  readAll(doc)
    .filter((m) => m.sentAt)
    .sort((a, b) => b.sentAt!.localeCompare(a.sentAt!));

const messagesOf = (outbox: unknown): unknown[] => (isRecord(outbox) && Array.isArray(outbox["messages"]) ? outbox["messages"] : []);

/** The `outbox` slice with these drafts added at the end. */
export function withDrafts(outbox: unknown, drafts: Draft[], now: string): Raw {
  const added = drafts.map((draft) => ({ id: newId("msg"), ...draft, addedAt: now }));
  return { ...(isRecord(outbox) ? outbox : {}), messages: [...messagesOf(outbox), ...added] };
}

/** The `outbox` slice with this message marked sent (`sentAt` a time), or back in the tray (`sentAt` null). */
export function withSentAt(outbox: unknown, id: string, sentAt: string | null): Raw {
  const messages = messagesOf(outbox).map((m) => {
    if (!isRecord(m) || m["id"] !== id) return m;
    const { sentAt: _was, ...rest } = m;
    return sentAt ? { ...rest, sentAt } : rest;
  });
  return { ...(isRecord(outbox) ? outbox : {}), messages };
}

/** The `outbox` slice without this message: thrown away. */
export function without(outbox: unknown, id: string): Raw {
  return { ...(isRecord(outbox) ? outbox : {}), messages: messagesOf(outbox).filter((m) => !isRecord(m) || m["id"] !== id) };
}

export interface Recipient {
  name: string;
  email: string;
  phone: string;
}

/** Who a message is for, as the wedding knows them now; null once they are no longer in it. */
export function recipient(doc: Knotwork, to: Outgoing["to"]): Recipient | null {
  const guests = readGuests(doc);
  if (to.kind === "guest") {
    const guest = guests[to.id];
    return guest ? { name: guestName(guest), email: guest.email, phone: "" } : null;
  }
  const crew = readCrew(doc);
  if (to.kind === "team") {
    const team = crew.teams.find((t) => t.id === to.id);
    return team ? { name: team.name, email: team.email, phone: team.phone } : null;
  }
  const person = crew.people.find((p) => p.id === to.id);
  if (!person) return null;
  const guest = person.guestId ? guests[person.guestId] : undefined;
  return { name: personName(person, guests), email: guest?.email ?? "", phone: person.phone };
}

/** The phone's own ways to send it: an email, a text, a WhatsApp, each filled in. */
export function ways(who: Recipient, outgoing: Outgoing): Reach[] {
  return message({ email: who.email, phone: who.phone }, outgoing.subject, outgoing.body);
}
