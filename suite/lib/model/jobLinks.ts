import type { Knotwork } from "@jfrusher/knotwork";
import { coming, resolveMembers } from "@/lib/cast/resolve";
import { formatClock } from "@/lib/minutes";
import { needs } from "@/lib/tables/needs";
import { cached, dayPlaces, guestName, personName, readBoxes, readCast, readCeremony, readCrew, readGuests, readSeating, readShots, readTableSetups } from "./slices";
import { readSeats } from "./seats";
import { LINK_KINDS, type JobLinks, type LinkRef, type SetupItem, type TableSetup } from "./types";

/**
 * What a job's links say, read live from the tools that own each thing, so a
 * renamed box or a re-seated guest needs nothing done to the job.
 */

export interface Linked {
  label: string;
  /** A box's contents, where a chair is, a supplier's number. */
  detail: string;
  /** Where the room plan marks it, for a table or a chair at one. */
  spot: { tableId: string; table: string; seat: number | null } | null;
}

export type LinkGroup =
  | "Boxes"
  | "Things in boxes"
  | "Tables"
  | "Chairs"
  | "Table setups"
  | "Areas"
  | "Guests"
  | "Helpers"
  | "Suppliers and teams"
  | "Parts of the day"
  | "Parts of the ceremony"
  | "Group photos";

export interface LinkOption extends Linked {
  ref: LinkRef;
  group: LinkGroup;
}

export type Slot = keyof JobLinks;

export const SLOTS: readonly Slot[] = ["with", "at", "nextTo", "also"];
export const SLOT_LABELS: Record<Slot, string> = { with: "With", at: "At", nextTo: "Next to", also: "Also" };

/** What each slot lists first. Everything else follows: nothing is kept out of any slot. */
export const SLOT_FIRST: Record<Slot, readonly LinkGroup[]> = {
  with: ["Boxes", "Things in boxes", "Table setups"],
  at: ["Tables", "Areas", "Parts of the day"],
  nextTo: ["Chairs", "Tables", "Areas"],
  also: ["Guests", "Helpers", "Suppliers and teams", "Parts of the day", "Parts of the ceremony", "Group photos"],
};

export const isWebAddress = (text: string) => /^https?:\/\/\S+$/i.test(text);

const item = (quantity: number, label: string) => (quantity > 1 ? `${label} × ${quantity}` : label);

/** How one table of a setup is laid, in words, and which tables are laid so. */
function laid(setup: TableSetup, tables: Record<string, { label: string }>): string {
  const words = (items: SetupItem[]) => needs({ ...setup, place: items.map((thing) => ({ ...thing, brings: "venue" as const })), middle: [] }, [1]).map((need) => item(need.total, need.name)).join(", ");
  const labels = setup.tableIds.flatMap((id) => (tables[id] ? [tables[id].label] : [])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return [
    setup.place.length && `Each place: ${words(setup.place)}`,
    setup.middle.length && `In the middle: ${words(setup.middle)}`,
    labels.length && `Lays ${labels.join(", ")}`,
  ]
    .filter(Boolean)
    .join(". ");
}

/** Everything a job can point at, in the order the picker lists it. */
export function linkOptions(doc: Knotwork): LinkOption[] {
  // Every job row on a board asks, so the list is made once per wedding.
  return cached(doc, "linkOptions", () => everyOption(doc));
}

function everyOption(doc: Knotwork): LinkOption[] {
  const boxes = readBoxes(doc).boxes;
  const seating = readSeating(doc);
  const guests = readGuests(doc);
  const seats = readSeats(doc);
  const crew = readCrew(doc);
  const cast = readCast(doc);
  const named = Object.values(guests)
    .map((guest) => ({ guest, name: guestName(guest) }))
    .filter((entry) => entry.name)
    .sort((a, b) => a.name.localeCompare(b.name));

  return [
    ...boxes.map((box): LinkOption => ({
      group: "Boxes",
      ref: { kind: "box", ref: box.id },
      label: `Box ${box.number}${box.name ? `, ${box.name}` : ""}`,
      detail: box.items.map((entry) => item(entry.quantity, entry.label)).join(", "),
      spot: null,
    })),
    ...boxes.flatMap((box) =>
      box.items.map((entry): LinkOption => ({
        group: "Things in boxes",
        ref: { kind: "item", ref: entry.id },
        label: item(entry.quantity, entry.label),
        detail: `in Box ${box.number}`,
        spot: null,
      })),
    ),
    ...Object.values(seating.tables)
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
      .map((table): LinkOption => ({
        group: "Tables",
        ref: { kind: "table", ref: table.id },
        label: table.label,
        detail: "",
        spot: { tableId: table.id, table: table.label, seat: null },
      })),
    ...named
      .filter(({ guest }) => seats.has(guest.id))
      .map(({ guest, name }): LinkOption => {
        const { tableId, table, seat } = seats.get(guest.id)!;
        return {
          group: "Chairs",
          ref: { kind: "chair", ref: guest.id },
          label: `${name}’s chair`,
          detail: seat === null ? table : `${table}, seat ${seat}`,
          spot: { tableId, table, seat },
        };
      }),
    ...readTableSetups(doc).setups.map((setup): LinkOption => ({
      group: "Table setups",
      ref: { kind: "setup", ref: setup.id },
      label: setup.name || "Unnamed setup",
      detail: laid(setup, seating.tables),
      spot: null,
    })),
    ...Object.values(seating.zones).map((zone): LinkOption => ({
      group: "Areas",
      ref: { kind: "zone", ref: zone.id },
      label: zone.label,
      detail: "",
      spot: null,
    })),
    ...named.map(({ guest, name }): LinkOption => ({
      group: "Guests",
      ref: { kind: "guest", ref: guest.id },
      label: name,
      detail: seats.get(guest.id)?.table ?? "",
      spot: null,
    })),
    ...crew.people.map((person): LinkOption => ({
      group: "Helpers",
      ref: { kind: "person", ref: person.id },
      label: personName(person, guests),
      detail: person.phone,
      spot: null,
    })),
    ...crew.teams.map((team): LinkOption => ({
      group: "Suppliers and teams",
      ref: { kind: "team", ref: team.id },
      label: team.name,
      detail: team.phone,
      spot: null,
    })),
    ...[...dayPlaces(doc)].map(([id, place]): LinkOption => ({
      group: "Parts of the day",
      ref: { kind: "block", ref: id },
      label: place.label,
      detail: [formatClock(place.startMin), place.location].filter(Boolean).join(", "),
      spot: null,
    })),
    ...readCeremony(doc).order.map((moment): LinkOption => ({
      group: "Parts of the ceremony",
      ref: { kind: "moment", ref: moment.id },
      label: moment.title,
      detail: moment.song?.title ?? "",
      spot: null,
    })),
    ...readShots(doc).sections.flatMap((section) =>
      section.shots.map((shot): LinkOption => {
        const resolved = resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, doc.event);
        return {
          group: "Group photos",
          ref: { kind: "shot", ref: shot.id },
          label: resolved.label,
          detail: coming(resolved.people).map((p) => p.name).join(", "),
          spot: null,
        };
      }),
    ),
  ];
}

export interface LinkView {
  slot: Slot;
  ref: LinkRef;
  /** Null when what it pointed at has gone. */
  found: (Linked & { kind: LinkRef["kind"] }) | null;
}

const key = (ref: LinkRef) => `${ref.kind}:${ref.ref}`;

/** A job's links as they read today, slot by slot; none for a job with none. */
export function viewLinks(doc: Knotwork, links: JobLinks | undefined): LinkView[] {
  if (!links || SLOTS.every((slot) => links[slot].length === 0)) return [];
  const known = new Map(linkOptions(doc).map((option) => [key(option.ref), option]));
  const found = (ref: LinkRef): LinkView["found"] => {
    if (ref.kind === "text") return { kind: ref.kind, label: ref.ref, detail: "", spot: null };
    const option = known.get(key(ref));
    if (option) return { kind: ref.kind, label: option.label, detail: option.detail, spot: option.spot };
    // A guest with no seat is still a guest: their chair is wherever they end up.
    const guest = ref.kind === "chair" ? readGuests(doc)[ref.ref] : undefined;
    return guest ? { kind: ref.kind, label: `${guestName(guest)}’s chair`, detail: "not seated yet", spot: null } : null;
  };
  return SLOTS.flatMap((slot) => links[slot].filter((ref) => LINK_KINDS.includes(ref.kind)).map((ref) => ({ slot, ref, found: found(ref) })));
}

/** The job's links with one added. */
export function withLink(links: JobLinks | undefined, slot: Slot, ref: LinkRef): JobLinks {
  const now = links ?? { with: [], at: [], nextTo: [], also: [] };
  return now[slot].some((other) => key(other) === key(ref)) ? now : { ...now, [slot]: [...now[slot], ref] };
}

export function withoutLink(links: JobLinks, slot: Slot, ref: LinkRef): JobLinks {
  return { ...links, [slot]: links[slot].filter((other) => key(other) !== key(ref)) };
}
