import { SLICE_NAMES, type SliceName } from "@jfrusher/knotwork";
import { larger, readTally } from "@/lib/tally/tally";
import { fingerprint } from "./fingerprint";
import { assemble, DERIVED, partInfo, partsOf } from "./parts";

/**
 * Three-way merge over a whole-document compare-and-set store, part by part.
 *
 * The server holds one document with one version (lib/documents), but two
 * partners editing different things in the same window should not have to
 * choose between their edits. Each side is cut into parts — a guest, a table,
 * a block, a job, or a slice that is edited as a whole (lib/documents/parts)
 * — and each part is compared with what the two sides last agreed: taken from
 * the server if only it changed, kept if only this side did, and a conflict
 * only if both changed the same part differently. Two people seating two
 * different guests merge; two people renaming the same table do not.
 */

/** What the two sides last agreed, part by part: part key → fingerprint. */
export type Agreed = Record<string, string>;

export interface PartConflict {
  /** Which part — see `lib/documents/parts`. */
  key: string;
  slice: SliceName;
  /** This side's value, or undefined where this side removed it. */
  mine: unknown;
  /** The server's value, ready to apply if the user takes it; undefined where it was removed. */
  theirs: unknown;
}

interface MergeResult {
  /** Ready to become the new local raw document. */
  raw: Record<string, unknown>;
  /** Parts changed on both sides. This side's value stands in `raw` until the user chooses. */
  conflicts: PartConflict[];
  /** Updated agreement: every part that is now settled. */
  agreed: Agreed;
  /**
   * True when anything in `raw` came from the server rather than from here.
   *
   * A caller that replaces the document unconditionally makes every accepted
   * server write bounce straight back — a version bump and a history row for a
   * document nobody changed, which the *other* tab then pulls and bounces
   * again. It also remounts the whole tool subtree on both devices every
   * poll. So: replace and push only when this is true.
   */
  adopted: boolean;
}

/**
 * The one part the app writes by itself, whenever a tab is hidden. Two people
 * at work both change it, and asking them to choose would stop saving over
 * something they cannot see: the larger of each count is kept.
 */
const COUNTER = "tally" satisfies SliceName;

const record = (value: unknown) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

/** Stands for a part one side does not have, so absence can be compared like a value. */
const ABSENT = "absent";

/**
 * A part's fingerprint, reading an empty field and a missing one as the same.
 *
 * Saving one guest writes every guest back with the fields they were missing
 * filled in, empty. Counted as an edit, that made each guest on the list a
 * conflict once another device had touched them. An empty list still counts:
 * `invitedTo: []` is invited to nothing, and missing is invited to everything.
 */
export function partFingerprint(value: unknown): string {
  return fingerprint(withoutEmpty(value));
}

function withoutEmpty(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutEmpty);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== "" && field !== null)
      .map(([name, field]) => [name, withoutEmpty(field)]),
  );
}

const fp = (parts: ReadonlyMap<string, unknown>, key: string) => (parts.has(key) ? partFingerprint(parts.get(key)) : ABSENT);

/** Whether a part is as last agreed. Agreements stored before 0.9.2 fingerprinted the empty fields too. */
const isAsAgreed = (parts: ReadonlyMap<string, unknown>, key: string, base: string) =>
  fp(parts, key) === base || (parts.has(key) && fingerprint(parts.get(key)) === base);

/**
 * The top-level key that marks a document as the example wedding. It is no
 * slice, so it is not a part: it is merged on its own below, and agreed under
 * its own name.
 */
export const EXAMPLE_MARK = "exampleWedding";

/** The names the example wedding comes with. */
const EXAMPLE_NAMES = "Alex & Sam";

/**
 * Whether this is the example wedding, edited or not. Once the couple's names
 * are changed it is somebody's own, whatever the mark says.
 */
export function isExampleWedding(raw: Record<string, unknown>): boolean {
  const event = raw["event"] as { coupleNames?: unknown } | undefined;
  // No names at all is the sample guests from the welcome page, which carry the mark too.
  return raw[EXAMPLE_MARK] === true && (!event?.coupleNames || event.coupleNames === EXAMPLE_NAMES);
}

/** What the file says about itself (src/envelope). Agreements already stored do not have these, so they are never agreed. */
const ENVELOPE = ["kind", "version", "sources"];

/** The top-level keys this version has never heard of, such as a slice a newer one added, each merged whole. */
const unknownKeys = (raw: Record<string, unknown>) =>
  Object.keys(raw).filter((key) => key !== EXAMPLE_MARK && !ENVELOPE.includes(key) && !(SLICE_NAMES as readonly string[]).includes(key));

export function fingerprintParts(raw: Record<string, unknown>): Agreed {
  const agreed: Agreed = {};
  for (const [key, value] of partsOf(raw)) agreed[key] = partFingerprint(value);
  for (const key of unknownKeys(raw)) agreed[key] = partFingerprint(raw[key]);
  if (raw[EXAMPLE_MARK] === true) agreed[EXAMPLE_MARK] = fingerprint(true);
  return agreed;
}

/**
 * `order`, with every id of `other` that is present and missing from it put in
 * after the id it follows in `other` — so a block added on the other side
 * lands where it was added, not at the end of the day.
 */
function weave(order: readonly string[], other: readonly string[], present: ReadonlySet<string>): string[] {
  const result = order.filter((id) => present.has(id));
  other.forEach((id, index) => {
    if (!present.has(id) || result.includes(id)) return;
    const before = other.slice(0, index).reverse().find((earlier) => result.includes(earlier));
    result.splice(before === undefined ? 0 : result.indexOf(before) + 1, 0, id);
  });
  return result;
}

/** One fingerprint for everything the published day is made from. */
function dayInputs(parts: ReadonlyMap<string, unknown>): string {
  const inputs = [...parts.entries()]
    .filter(([key]) => {
      const { slice } = partInfo(key);
      return slice === "timeline" || slice === "event";
    })
    .map(([key, value]) => `${key}=${fingerprint(value)}`)
    .sort();
  return fingerprint(inputs);
}

/**
 * A seat is stored twice, on the guest and on the table, and the two merge
 * apart, so a settled merge, or an undo, can leave a deleted guest in a chair,
 * a guest at two tables, or a table that does not list somebody sitting at it.
 * The account refuses some of those for good. The guest's own record decides,
 * and the tables follow. Returns `raw` itself where they already agree.
 */
export function settleSeats(raw: Record<string, unknown>): Record<string, unknown> {
  const seating = record(raw["seating"]);
  const guests = { ...record(raw["guests"]) };
  const tables = { ...record(seating["tables"]) };
  if (!raw["guests"]) return raw;

  const chairs = (table: unknown): unknown[] => {
    const seated = record(table)["assignedGuestIds"];
    return Array.isArray(seated) ? seated : [];
  };
  const numbered = (table: unknown) => record(table)["seatMode"] === "seat";
  const seatOf = (id: string) => record(guests[id])["assignedTableId"];
  const placed = new Set<unknown>();
  let changed = false;

  for (const [tableId, table] of Object.entries(tables)) {
    const seated = chairs(table);
    const kept = seated.map((id) => {
      if (typeof id !== "string" || id === "") return null;
      // A guest with no record of a seat at all is left where the table has them.
      const stays = id in guests && !placed.has(id) && (seatOf(id) === undefined || seatOf(id) === tableId);
      if (stays) placed.add(id);
      return stays ? id : null;
    });
    if (kept.every((id, i) => id === seated[i] || (id === null && !seated[i]))) continue;
    // A seat-numbered table keeps its holes.
    tables[tableId] = { ...record(table), assignedGuestIds: numbered(table) ? kept : kept.filter((id) => id !== null) };
    changed = true;
  }

  for (const id of Object.keys(guests)) {
    const tableId = seatOf(id);
    if (typeof tableId !== "string" || placed.has(id)) continue;
    const table = record(tables[tableId]);
    const seated = [...chairs(table)];
    const capacity = typeof table["capacity"] === "number" ? table["capacity"] : Infinity;
    const hole = numbered(table) ? seated.findIndex((taken) => !taken) : -1;
    if (tableId in tables && seated.filter(Boolean).length < capacity) {
      if (hole === -1) seated.push(id);
      else seated[hole] = id;
      tables[tableId] = { ...table, assignedGuestIds: seated };
    } else {
      guests[id] = { ...record(guests[id]), assignedTableId: null, assignedSeatId: null };
    }
    changed = true;
  }

  // A numbered seat is its place in the table's list, and two guests cannot hold one.
  for (const [tableId, table] of Object.entries(tables)) {
    if (!numbered(table)) continue;
    chairs(table).forEach((id, index) => {
      const seat = `seat_${tableId}_${index}`;
      if (typeof id !== "string" || !(id in guests) || record(guests[id])["assignedSeatId"] === seat) return;
      if (seatOf(id) === undefined) return;
      guests[id] = { ...record(guests[id]), assignedSeatId: seat };
      changed = true;
    });
  }

  return changed ? { ...raw, guests, seating: { ...seating, tables } } : raw;
}

/**
 * @param publishDay  the day as published from a document's timeline and event;
 *                    used only when the merged timeline is neither side's own
 */
export function mergeCloudDocument(
  localRaw: Record<string, unknown>,
  serverRaw: Record<string, unknown>,
  agreedBefore: Agreed,
  publishDay: (raw: Record<string, unknown>) => unknown,
): MergeResult {
  const mine = partsOf(localRaw);
  const theirs = partsOf(serverRaw);
  const merged = new Map<string, unknown>();
  const agreed: Agreed = { ...agreedBefore };
  const conflicts: PartConflict[] = [];
  const orders: string[] = [];
  let adopted = false;

  // This side's order first, so an unchanged document assembles as it was.
  const keys = [...mine.keys(), ...[...theirs.keys()].filter((key) => !mine.has(key))];
  for (const key of keys) {
    if (partInfo(key).order) {
      orders.push(key);
      continue;
    }
    const mineFp = fp(mine, key);
    const theirFp = fp(theirs, key);
    if (mineFp === theirFp) {
      if (mine.has(key)) merged.set(key, mine.get(key));
      agreed[key] = mineFp;
      continue;
    }
    // A part missing from the agreement was not there when the two last agreed.
    const base = agreedBefore[key] ?? ABSENT;
    const changedHere = !isAsAgreed(mine, key, base);
    const changedThere = !isAsAgreed(theirs, key, base);
    if (changedHere && changedThere && key === COUNTER) {
      merged.set(key, larger(readTally({ tally: record(mine.get(key)) }), readTally({ tally: record(theirs.get(key)) })));
      agreed[key] = theirFp;
      adopted = true;
      continue;
    }
    if (changedHere && changedThere) {
      conflicts.push({ key, slice: partInfo(key).slice, mine: mine.get(key), theirs: theirs.get(key) });
      if (mine.has(key)) merged.set(key, mine.get(key));
      continue;
    }
    if (changedThere) {
      if (theirs.has(key)) merged.set(key, theirs.get(key));
      agreed[key] = theirFp;
      adopted = true;
      continue;
    }
    // Changed here only: kept, and agreed once a push is accepted.
    if (mine.has(key)) merged.set(key, mine.get(key));
  }

  // A list's order is never a conflict. Only the server moved it: theirs.
  // Otherwise this side's, with the records only the server has woven in.
  for (const key of orders) {
    const mineOrder = (mine.get(key) as string[] | undefined) ?? [];
    const theirOrder = (theirs.get(key) as string[] | undefined) ?? [];
    const prefix = key.slice(0, -"#order".length);
    const present = new Set(
      [...merged.keys()].filter((part) => part.startsWith(`${prefix}/`)).map((part) => part.slice(prefix.length + 1)),
    );
    const onlyThere = fp(mine, key) === (agreedBefore[key] ?? ABSENT) && fp(theirs, key) !== fp(mine, key);
    const order = onlyThere ? weave(theirOrder, mineOrder, present) : weave(mineOrder, theirOrder, present);
    merged.set(key, order);
    if (fingerprint(order) === fp(theirs, key)) {
      agreed[key] = fp(theirs, key);
      if (fp(theirs, key) !== fp(mine, key)) adopted = true;
    }
  }

  // Records of a slice this side lacks altogether bring the rest of it with them.
  for (const key of [...merged.keys()]) {
    const { slice } = partInfo(key);
    if (key !== slice && !merged.has(slice) && theirs.has(slice)) merged.set(slice, theirs.get(slice));
  }

  // Seeded from the server and overlaid with this side, so a key only the
  // server has survives; every slice with parts is then set from them.
  let raw = assemble(merged, { ...serverRaw, ...localRaw });

  // The same rule as for a part, or a tab still on an older version would put
  // its stale copy of a newer section back over the account's.
  const ours = new Map(unknownKeys(localRaw).map((key) => [key, localRaw[key]]));
  const newer = new Map(unknownKeys(serverRaw).map((key) => [key, serverRaw[key]]));
  for (const key of new Set([...ours.keys(), ...newer.keys()])) {
    const theirFp = fp(newer, key);
    const takeTheirs = isAsAgreed(ours, key, agreedBefore[key] ?? ABSENT);
    const from = takeTheirs ? newer : ours;
    if (from.has(key)) raw[key] = from.get(key);
    else delete raw[key];
    if (takeTheirs || fp(ours, key) === theirFp) agreed[key] = theirFp;
    if (takeTheirs && fp(ours, key) !== theirFp) adopted = true;
  }

  // The published day follows whichever timeline and event it is: this
  // side's, the server's, or — when they were merged from both — worked out
  // again from the merged ones.
  const inputs = dayInputs(merged);
  if (inputs === dayInputs(mine)) raw[DERIVED] = localRaw[DERIVED];
  else if (inputs === dayInputs(theirs)) raw[DERIVED] = serverRaw[DERIVED];
  else raw[DERIVED] = publishDay(raw);
  if (raw[DERIVED] === undefined) delete raw[DERIVED];

  // The example mark follows whichever side changed it since they last
  // agreed. Left to the key overlay above it could never be taken off: a
  // device that still held the mark from before the couple made the wedding
  // their own would put it back on every merge.
  const markHere = localRaw[EXAMPLE_MARK] === true;
  const markThere = serverRaw[EXAMPLE_MARK] === true;
  const markBefore = EXAMPLE_MARK in agreedBefore;
  const marked = markHere === markBefore ? markThere : markHere;
  if (marked) raw[EXAMPLE_MARK] = true;
  else delete raw[EXAMPLE_MARK];
  if (marked === markThere) {
    if (marked) agreed[EXAMPLE_MARK] = fingerprint(true);
    else delete agreed[EXAMPLE_MARK];
    if (marked !== markHere) adopted = true;
  }

  // Not while a question is open: the seat answered for may be either one.
  if (conflicts.length === 0) {
    const settled = settleSeats(raw);
    if (settled !== raw) {
      raw = settled;
      adopted = true;
    }
  }

  return { raw, conflicts, agreed, adopted };
}
