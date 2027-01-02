/** The Delegation document model. Jobs, the people who do them, and the day they hang off. */

import type { Box, JobLinks } from "@/lib/model/types";

/**
 * The day as Timeline exported it: already resolved to clock times, and never
 * edited here. Delegation owns the work, Timeline owns the clock.
 */
export interface DayBlock {
  id: string;
  label: string;
  lane: string;
  location: string;
  notes: string;
  tags: string[];
  startMin: number;
  contentEndMin: number;
  endMin: number;
  anchored: boolean;
  moment: boolean;
}

export interface ImportedDay {
  version: number;
  /** The version of Timeline that wrote the file. Shown, never acted on. */
  appVersion: string;
  date: string;
  coupleNames: string;
  venueName: string;
  curfewMin: number;
  /** Null until somebody sets the clocks. */
  utcOffsetMin: number | null;
  lanes: string[];
  blocks: DayBlock[];
}

/**
 * A supplier or a group: the caterer, the venue, the family. Seeded from the
 * day's tags on import, then the user's to rename, merge or delete — `tag`
 * only records where it came from, so a later import can tell a genuinely new
 * supplier from one that has since been renamed.
 */
export interface Team {
  id: string;
  tag: string | null;
  name: string;
  phone: string;
  notes: string;
  /** For sending the call sheet. */
  email: string;
  /** Agreed total. Null if nothing has been agreed. */
  cost: number | null;
  deposit: number | null;
  /** ISO dates, or "" for "not yet". */
  depositPaidOn: string;
  balanceDueOn: string;
  balancePaidOn: string;
  confirmedOn: string;
  /** When they are due on the day, in minutes from its 00:00. See the wedding's `Team`. */
  arrivalMin?: number | null;
  /** What their link also shows. See the wedding's `Team`. */
  shares?: string[];
  /** What their sheet says to them. See the wedding's `Team`. */
  sheetNote?: string;
}

export interface Person {
  id: string;
  name: string;
  teamId: string | null;
  phone: string;
  notes: string;
  /**
   * The guest this is, when it is one.
   *
   * A best man is on the guest list and is also holding the rings; a bridesmaid
   * is at table two and is also getting the bride down the aisle. Without this
   * they get typed twice and one copy goes stale. Linked, the name is read from
   * the guest list, so a spelling corrected there is corrected here.
   *
   * Null for the people who are only crew — the florist, the band, the venue
   * coordinator — who are not guests and should not be added to the list to
   * become one.
   */
  guestId: string | null;
}

/**
 * One piece of work, hung off a block of the day. It has no time of its own:
 * it happens when its block happens, and moves when the block moves.
 */
export interface Job {
  id: string;
  /** The only link back to Timeline, or null for a task not part of the day. */
  blockId: string | null;
  label: string;
  notes: string;
  /** Who owns it when no name is on it yet. */
  teamId: string | null;
  /** More than one, because some jobs take more than one pair of hands. */
  personIds: string[];
  /** A task's done-by date, the Checklist's. Read here only to print it. */
  dueOn?: string;
  links?: JobLinks;
}

export interface DelegationDoc {
  schemaVersion: number;
  appVersion: string;
  day: ImportedDay | null;
  teams: Team[];
  people: Person[];
  jobs: Job[];
  /** What the couple intends to spend in total, or null if they have not said. */
  budget: number | null;
  /** Boxes' own, read so a carrier's sheet shows what they take. Never written back. */
  boxes: Box[];
}

/**
 * A job whose block is no longer in the day. Derived, never stored: the day is
 * what changes, and a stored flag would go stale the moment it did. A job with
 * no block was never on the day, and is a task, not an orphan.
 */
export function isOrphan(doc: DelegationDoc, job: Job): boolean {
  return job.blockId !== null && !doc.day?.blocks.some((block) => block.id === job.blockId);
}

/** The block a job hangs off, or null if the day no longer has it. */
export function blockFor(doc: DelegationDoc, job: Job): DayBlock | null {
  return doc.day?.blocks.find((block) => block.id === job.blockId) ?? null;
}

/** What to print for a job's owner: the named people, or the team, or nobody. */
export function assigneeNames(doc: DelegationDoc, job: Job): string[] {
  const named = job.personIds
    .map((id) => doc.people.find((person) => person.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  if (named.length > 0) return named;

  const team = doc.teams.find((entry) => entry.id === job.teamId);
  return team ? [team.name] : [];
}
