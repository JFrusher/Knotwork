import type { Knotwork } from "@jfrusher/knotwork";
import { guestName, readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import type { RsvpLinkSettings } from "./settings";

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
  /** Empty when the link is open to anyone. */
  people: Array<{ name: string; key: string }>;
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 128 bits, base64url: the same guest has the same key on every device that holds the link's key. */
export async function responseKey(linkKey: string, guestId: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${linkKey}:${guestId}`));
  return base64Url(new Uint8Array(digest).slice(0, 16));
}

/** Whether a guest is one this link is for. Plus-ones answer through their host. */
function inScope(guest: Guest, scope: RsvpLinkSettings["scope"]): boolean {
  if (guest.plusOneOf) return false;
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

export async function rsvpForm(doc: Knotwork, link: RsvpLinkSettings, linkKey: string): Promise<RsvpForm> {
  const people =
    link.mode === "open"
      ? []
      : await Promise.all(
          Object.values(readGuests(doc))
            .filter((guest) => inScope(guest, link.scope) && guestName(guest))
            .sort((a, b) => guestName(a).localeCompare(guestName(b)))
            .map(async (guest) => ({ name: guestName(guest), key: await responseKey(linkKey, guest.id) })),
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
    people,
  };
}
