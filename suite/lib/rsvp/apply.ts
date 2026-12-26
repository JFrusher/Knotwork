import { placeGuests } from "@/lib/guests/edit";
import type { Knotwork } from "@jfrusher/knotwork";
import { changeGuests, dropGuests, type GuestSlices } from "@/lib/guests/edit";
import { householdAddress, householdId } from "@/lib/guests/households";
import { newGuest } from "@/lib/model/factories";
import { guestName, readGuests } from "@/lib/model/slices";
import type { Guest, RsvpStatus } from "@/lib/model/types";
import type { RsvpAnswer } from "./answer";
import { responseKey } from "./form";
import { readSecret, type RsvpLinkSettings, type RsvpQuestion } from "./settings";

/**
 * Putting a guest's answer into the guest list, using Seating's own commands
 * for what they touch. The server never does this: the couple's browser opens
 * the answer and makes these changes, so they are on the one undo stack.
 *
 * An answer sorts into one of four kinds, and only one is ever applied
 * without the couple looking:
 *  - `reply`: a named guest's first answer. Straight in, when the couple chose that.
 *  - `changed`: a guest who already answered, answering again. Always checked.
 *  - `new`: someone not on the list. Always checked.
 *  - `plus-ones`: an answer that brings others. Always checked.
 */
export interface Opened {
  responseKey: string;
  linkId: string;
  submittedAt: string;
  late: boolean;
  /** The guest sent an earlier answer that this one replaced, applied or not. */
  replaced?: boolean;
  answer: RsvpAnswer;
}

export type Kind = "reply" | "changed" | "new" | "plus-ones";

export interface Item extends Opened {
  kind: Kind;
  /** The guest it is from, when they are on the list. */
  guestId: string | null;
  /** Said no, and has a table. Putting the answer in empties their chair, and the couple is told. */
  seated: boolean;
  /** Applies with no one looking: a first answer from a named guest, on a link set to add them. */
  straight: boolean;
}

const STATUS: Record<RsvpAnswer["status"], RsvpStatus> = { yes: "confirmed", no: "declined", maybe: "pending" };

/** Which of the wedding's guests each answer key is: the key is a hash, so it is found by hashing. */
export async function guestsByKey(doc: Knotwork): Promise<Map<string, Guest>> {
  const secret = readSecret(doc);
  const entries = secret ? await Promise.all(Object.values(readGuests(doc)).map(async (guest) => [await responseKey(secret, guest.id), guest] as const)) : [];
  const map = new Map(entries);
  // Someone added from an answer is found again by the key they answered with.
  for (const guest of Object.values(readGuests(doc))) if (guest.rsvpKey) map.set(guest.rsvpKey, guest);
  return map;
}

export function sortAnswers(
  opened: Opened[],
  byKey: (linkId: string) => Map<string, Guest> | undefined,
  link: (linkId: string) => RsvpLinkSettings | undefined,
): Item[] {
  return opened.map((answer) => {
    const guest = byKey(answer.linkId)?.get(answer.responseKey) ?? null;
    // A status the couple set by hand is theirs: an answer that differs from it waits for them.
    let differs = guest !== null && guest.rsvpStatus !== "pending" && guest.rsvpStatus !== STATUS[answer.answer.status];
    // The same for an address already written down: a different one is never put over it unseen.
    if (guest && answer.answer.address) {
      const all = Object.fromEntries([...byKey(answer.linkId)!.values()].map((g) => [g.id, g]));
      const held = householdAddress(guest, all);
      differs ||= held !== "" && held !== answer.answer.address;
    }
    const kind: Kind = !guest ? "new" : answer.answer.plusOnes?.length ? "plus-ones" : guest.rsvpAt || answer.replaced || differs ? "changed" : "reply";
    return {
      ...answer,
      kind,
      guestId: guest?.id ?? null,
      seated: Boolean(guest?.assignedTableId) && answer.answer.status === "no",
      straight: kind === "reply" && link(answer.linkId)?.apply === "straight",
    };
  });
}

const splitName = (name: string) => {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
};

/** The slices with one answer put in. A late answer, a new face and a declined host are tagged, so they can be found. */
export function applyItem(slices: GuestSlices, item: Item, link: RsvpLinkSettings | undefined, questions: RsvpQuestion[] = []): GuestSlices {
  const { answer } = item;
  let next = slices;
  // Looked up again: they may have been taken off the list since the answer was sorted.
  let hostId = item.guestId !== null && item.guestId in slices.guests ? item.guestId : null;
  const tag = (id: string, label: string) => (next = changeGuests(next, [id], { addTag: label }));

  if (hostId) {
    next = changeGuests(next, [hostId], { rsvpStatus: STATUS[answer.status] });
    if (answer.diet) next = changeGuests(next, [hostId], { dietaryRaw: answer.diet });
    const held = next.guests[hostId] as Record<string, unknown>;
    next = {
      ...next,
      guests: {
        ...next.guests,
        [hostId]: {
          ...held,
          rsvpAt: answer.at,
          ...(answer.events ? { rsvpEvents: answer.events } : {}),
          ...(answer.answers ? { rsvpAnswers: { ...(held["rsvpAnswers"] as object | undefined), ...answer.answers } } : {}),
          ...(answer.message ? { notes: [held["notes"], `RSVP message: ${answer.message}`].filter(Boolean).join("\n") } : {}),
        },
      },
    };
  } else {
    const preset = link?.preset;
    const made = newGuest({
      ...splitName(answer.name),
      rsvpStatus: STATUS[answer.status],
      dietaryRaw: answer.diet ?? "",
      notes: answer.message ? `RSVP message: ${answer.message}` : "",
      rsvpAt: answer.at,
      ...(answer.events ? { rsvpEvents: answer.events } : {}),
      ...(answer.answers ? { rsvpAnswers: answer.answers } : {}),
      rsvpKey: item.responseKey,
      side: preset?.side || "",
      tags: [...(preset?.tags ?? []), "RSVP: new, check"],
    });
    hostId = made.id;
    next = { ...next, guests: { ...next.guests, [made.id]: made as unknown as Record<string, unknown> } };
    // Read from their own words, as the Guests page does.
    if (answer.diet) next = changeGuests(next, [made.id], { dietaryRaw: answer.diet });
    const presetGroup = preset?.groupId || (preset?.subgroupId ? ((next.seating["subgroups"] ?? {}) as Record<string, { parentGroupId?: string | null }>)[preset.subgroupId]?.parentGroupId : null);
    if (presetGroup) next = joinGroup(next, made.id, presetGroup, preset?.subgroupId ?? null);
  }

  const placed = groupFromAnswers(next, hostId, answer.answers, questions);
  if (placed) next = placed;
  // One address for the household, as when the couple type it on the Guests page.
  // Only from a link that asks. Someone at home with an address of their own, not the household's, keeps it.
  if (answer.address && link?.fields.address) {
    const all = next.guests as unknown as Record<string, Guest>;
    const home = householdId(all[hostId]!, all);
    const was = householdAddress(all[hostId]!, all);
    const moving = Object.values(all).filter((g) => g.id === hostId || (householdId(g, all) === home && (!g.postalAddress || g.postalAddress === was)));
    next = changeGuests(next, moving.map((g) => g.id), { postalAddress: answer.address });
  }
  if (item.late) tag(hostId, "RSVP: late");
  // The plus-ones this person's answer brought before are updated by name, not added again; any it no longer names go.
  const before = (Object.values(next.guests) as Guest[]).filter((g) => g.plusOneOf === hostId && g.rsvpFrom === item.responseKey);
  const kept = new Set<string>();
  for (const plus of answer.plusOnes ?? []) {
    const same = before.find((g) => !kept.has(g.id) && guestName(g).toLowerCase() === plus.name.trim().toLowerCase());
    if (same) {
      kept.add(same.id);
      next = changeGuests(next, [same.id], { dietaryRaw: plus.diet ?? "" });
      next = changeGuests(next, [same.id], { rsvpStatus: answer.status === "yes" ? "confirmed" : "pending" });
      continue;
    }
    const host = next.guests[hostId] as { side?: Guest["side"]; groupId?: string | null; subgroupId?: string | null; familyId?: string | null };
    const made = newGuest({
      ...splitName(plus.name),
      rsvpStatus: answer.status === "yes" ? "confirmed" : "pending",
      dietaryRaw: plus.diet ?? "",
      plusOneOf: hostId,
      side: host.side ?? "",
      rsvpAt: answer.at,
      rsvpFrom: item.responseKey,
      tags: ["RSVP: new, check"],
    });
    next = { ...next, guests: { ...next.guests, [made.id]: made as unknown as Record<string, unknown> } };
    if (plus.diet) next = changeGuests(next, [made.id], { dietaryRaw: plus.diet });
    // In their host's group and household, which count them as a member.
    if (host.groupId) next = joinGroup(next, made.id, host.groupId, host.subgroupId ?? null);
    if (host.familyId) next = joinFamily(next, made.id, host.familyId);
  }
  // An answer that does not mention plus-ones, from a host saying no, leaves the ones already confirmed to be checked, not dropped.
  const gone = answer.status === "no" && !answer.plusOnes ? [] : before.filter((g) => !kept.has(g.id)).map((g) => g.id);
  if (gone.length) next = dropGuests(next, gone);
  // A host who says no while a plus-one of theirs is still down as coming: flagged, never changed.
  if (answer.status === "no") {
    for (const guest of Object.values(next.guests) as Guest[]) {
      if (guest.plusOneOf === hostId && guest.rsvpStatus === "confirmed") tag(guest.id, "RSVP: host declined, check");
    }
  }
  return next;
}

/** "How do you know us?": a choice that names a group puts a guest who has none in it. A group since deleted is ignored. */
function groupFromAnswers(slices: GuestSlices, guestId: string, answers: RsvpAnswer["answers"], questions: RsvpQuestion[]): GuestSlices | null {
  const guest = slices.guests[guestId] as Record<string, unknown> | undefined;
  if (!answers || !guest || guest["groupId"]) return null;
  const groups = (slices.seating["groups"] ?? {}) as Record<string, unknown>;
  for (const q of questions) {
    const chosen = answers[q.id];
    const groupId = typeof chosen === "string" ? q.groups[chosen] : undefined;
    // As the couple moving them would: their family comes with them.
    if (groupId && groupId in groups) return placeGuests(slices, [guestId], groupId);
  }
  return null;
}

/** Puts a guest in a group (and subgroup) on both sides: the guest names it, and the group lists them. A group since deleted is ignored. */
function joinGroup(slices: GuestSlices, guestId: string, groupId: string, subgroupId: string | null): GuestSlices {
  const groups = (slices.seating["groups"] ?? {}) as Record<string, { memberIds?: string[] }>;
  const subgroups = (slices.seating["subgroups"] ?? {}) as Record<string, { memberIds?: string[] }>;
  const group = groups[groupId];
  if (!group) return slices;
  const sub = subgroupId ? subgroups[subgroupId] : undefined;
  const listed = (entry: { memberIds?: string[] }) => ({ ...entry, memberIds: [...new Set([...(entry.memberIds ?? []), guestId])] });
  return {
    guests: { ...slices.guests, [guestId]: { ...(slices.guests[guestId] as Record<string, unknown>), groupId, subgroupId: sub ? subgroupId : null } },
    seating: { ...slices.seating, groups: { ...groups, [groupId]: listed(group) }, ...(sub && subgroupId ? { subgroups: { ...subgroups, [subgroupId]: listed(sub) } } : {}) },
  };
}

/** In the host's household, which lists them too. A household since deleted is ignored; none is ever made. */
function joinFamily(slices: GuestSlices, guestId: string, familyId: string): GuestSlices {
  const families = (slices.seating["families"] ?? {}) as Record<string, { memberIds?: string[] }>;
  const family = families[familyId];
  if (!family) return slices;
  return {
    guests: { ...slices.guests, [guestId]: { ...(slices.guests[guestId] as Record<string, unknown>), familyId } },
    seating: { ...slices.seating, families: { ...families, [familyId]: { ...family, memberIds: [...new Set([...(family.memberIds ?? []), guestId])] } } },
  };
}

export const describe = (item: Item, guestsNow: Record<string, Guest>): string => {
  const name = item.guestId ? guestName(guestsNow[item.guestId] ?? ({ firstName: item.answer.name, lastName: "" } as Guest)) : item.answer.name;
  const said = item.answer.status === "yes" ? "is coming" : item.answer.status === "no" ? "can’t come" : "can’t say yet";
  return `${name} ${said}`;
};
