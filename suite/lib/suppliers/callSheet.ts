import { atSitting, readSittings } from "@/lib/seating/sittings";
import type { Knotwork } from "@jfrusher/knotwork";
import type { Brand } from "@/lib/brand/brand";
import { formatClock } from "@/lib/minutes";
import { longDate } from "@/lib/dates";
import { dietaryMeta, DIETARY_META, dietaryNeeds } from "@/lib/model/dietary";
import { isComing, readCrew, readGuests, readSeating, readTimeline, resolvedDay } from "@/lib/model/slices";
import { arrivalOf, withCards } from "./arrivals";
import { sharedRoom, sharedTables, type SharedRoom, type SharedTable } from "@/lib/share/snapshot";
import { readTableSetups } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import type { Table as SeatTable, TableSetup } from "@/lib/model/types";
import { inOurColours } from "@/lib/tables/colours";
import { needs, type Need } from "@/lib/tables/needs";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { calendarDay, type CalendarDay, type CalendarEvent } from "@/apps/timeline/render/ics/calendar";
import { dining, eveningOnly } from "@/lib/rsvp/dining";

/**
 * One supplier's own call sheet: when to arrive, who of theirs is named, and
 * what they are doing, when and where. What a supplier's link shows.
 *
 * Only theirs. No guest is named on it, and nothing of any other supplier's:
 * the wedding's names, date and venue, the jobs that are this supplier's —
 * given to the team, or to someone in it — and the parts of the day carrying
 * their tag, for their calendar. The couple can also tick, per supplier, head
 * counts, diet counts by table, the room plan, how tables are laid and the whole running order
 * (`Team.shares`).
 */
export interface CallSheet {
  wedding: { names: string; date: string; venue: string };
  supplier: string;
  /** "07:45", or "" where their card does not say. */
  arrival: string;
  people: string[];
  /** What the couple or planner wrote for this supplier alone. */
  note?: string;
  /** On the day, soonest first. */
  jobs: Array<{ label: string; when: string; where: string; during: string }>;
  /** Before the day, with the date each is wanted by. */
  before: Array<{ label: string; by: string }>;
  /** The parts of the day with their tag: the file the Timeline downloads for them. */
  calendar: CalendarDay;
  /** Where ticked: everyone who has not said no, and how many chose each main course. */
  numbers?: { coming: number; toReply: number; children?: number; courses: Array<{ course: string; count: number }> };
  /** Where ticked: how many of each diet at each table. Counts and table names only. */
  diets?: Array<{ table: string; counts: Array<{ diet: string; count: number }> }>;
  /** Where ticked: the floor and its tables, never who sits where. */
  room?: { tables: SharedTable[]; room: SharedRoom };
  /** Where ticked: each way of laying a table that some table uses, those tables, and what laying them takes. */
  setups?: Array<{ setup: TableSetup; tables: string[]; on: Pick<SeatTable, "type" | "capacity" | "sizeUnits" | "perSideSeats"> & { pixelsPerUnit: number }; needs: Need[] }>;
  /** Where the wedding seats them again, such as dinner: the same ticked diets and room, sitting by sitting. */
  sittings?: Array<{ name: string } & Pick<CallSheet, "diets" | "room">>;
  /** Where ticked: every part of the day, soonest first. */
  wholeDay?: CalendarEvent[];
  /** The planner, where the wedding has one who has given their name. */
  plannedBy?: Brand;
}

export function callSheet(doc: Knotwork, teamId: string, brand: Brand | null): CallSheet | null {
  const crew = readCrew(doc);
  const team = crew.teams.find((entry) => entry.id === teamId);
  if (!team) return null;
  const timeline = readTimeline(doc);
  const blocks = new Map(timeline.blocks.map((block) => [block.id, block]));
  const times = new Map(resolvedDay(doc).map((block) => [block.id, block]));
  const theirs = new Set(crew.people.filter((person) => person.teamId === teamId).map((person) => person.id));
  const jobs = crew.jobs.filter((job) => job.teamId === teamId || job.personIds.some((id) => theirs.has(id)));
  const arrival = arrivalOf(team, timeline.tagDetails);

  const shares = Array.isArray(team.shares) ? team.shares : [];

  return {
    ...(shares.includes("numbers") ? { numbers: headCounts(doc) } : {}),
    ...(shares.includes("diets") ? { diets: dietsByTable(doc) } : {}),
    ...(shares.includes("room") ? floorPlan(doc) : {}),
    ...(shares.includes("setups") ? tableSetups(doc) : {}),
    ...furtherSittings(doc, shares),
    ...(shares.includes("day") ? { wholeDay: calendarDay(timeline).events } : {}),
    ...(brand ? { plannedBy: brand } : {}),
    // No key at all when empty, so no sheet already sent counts as changed.
    ...(typeof team.sheetNote === "string" && team.sheetNote.trim() ? { note: team.sheetNote.trim() } : {}),
    wedding: { names: doc.event.coupleNames, date: doc.event.date, venue: doc.event.venueName },
    supplier: team.name,
    arrival: arrival === null ? "" : formatClock(arrival),
    people: crew.people.filter((person) => theirs.has(person.id)).map((person) => person.name),
    jobs: jobs
      .filter((job) => job.blockId !== null && times.has(job.blockId))
      .map((job) => ({ job, time: times.get(job.blockId!)!, block: blocks.get(job.blockId!) }))
      .sort((a, b) => a.time.startMin - b.time.startMin)
      .map(({ job, time, block }) => ({
        label: job.label,
        when: `${formatClock(time.startMin)}–${formatClock(time.contentEndMin)}`,
        where: block?.location ?? "",
        during: block?.label ?? "",
      })),
    before: jobs
      .filter((job) => job.blockId === null)
      .map((job) => ({ label: job.label, by: job.dueOn ? longDate(job.dueOn) : "" })),
    // No tag, no blocks of theirs: the same nothing the Timeline has for them.
    calendar: team.tag === null ? { couple: "", tagLabel: "", events: [] } : calendarDay({ ...timeline, tagDetails: withCards(timeline.tagDetails, crew.teams) }, team.tag),
  };
}

/** No key at all for one sitting, so no sheet already sent counts as changed. */
function furtherSittings(doc: Knotwork, shares: readonly string[]): Pick<CallSheet, "sittings"> {
  if (!shares.includes("diets") && !shares.includes("room")) return {};
  const sittings = readSittings(doc).map((sitting) => {
    const there = atSitting(doc, sitting);
    return {
      name: sitting.name,
      ...(shares.includes("diets") ? { diets: dietsByTable(there) } : {}),
      ...(shares.includes("room") ? floorPlan(there) : {}),
    };
  });
  return sittings.length > 0 ? { sittings } : {};
}

function headCounts(doc: Knotwork): NonNullable<CallSheet["numbers"]> {
  const coming = dining(doc);
  const counts = new Map<string, number>();
  for (const { entree } of coming) if (entree) counts.set(entree, (counts.get(entree) ?? 0) + 1);
  const courses = [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([course, count]) => ({ course, count }));
  const unchosen = coming.length - coming.filter((guest) => guest.entree).length;
  return {
    coming: coming.length,
    toReply: coming.filter((guest) => guest.rsvpStatus !== "confirmed").length,
    children: coming.filter((guest) => guest.child).length,
    courses: courses.length > 0 && unchosen > 0 ? [...courses, { course: "Not chosen yet", count: unchosen }] : courses,
  };
}

function dietsByTable(doc: Knotwork): NonNullable<CallSheet["diets"]> {
  const eating = Object.values(readGuests(doc)).filter((guest) => guest.dietary && isComing(guest));
  const evening = eveningOnly(doc);
  const seated = new Set<string>();
  const tables = Object.values(readSeating(doc).tables)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }) || a.id.localeCompare(b.id))
    .map((table) => {
      const here = eating.filter((guest) => table.assignedGuestIds.includes(guest.id));
      for (const guest of here) seated.add(guest.id);
      return { table: table.label, here };
    });
  const rest = eating.filter((guest) => !seated.has(guest.id));
  tables.push({ table: "Not seated yet", here: rest.filter((guest) => !evening.has(guest.id)) }, { table: "Evening only", here: rest.filter((guest) => evening.has(guest.id)) });
  return tables
    .filter(({ here }) => here.length > 0)
    .map(({ table, here }) => {
      const counts = new Map<string, number>();
      // Never the stored string itself: anything that is not a known diet is "Other".
      for (const need of here.flatMap(dietaryNeeds)) {
        const diet = (dietaryMeta(need) ?? DIETARY_META.other).label;
        counts.set(diet, (counts.get(diet) ?? 0) + 1);
      }
      // Sorted, here and in the plan: an order that differed between devices would read as a change.
      return { table, counts: [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([diet, count]) => ({ diet, count })) };
    });
}

/** The floor plan, once there is a table on it. The guests' page settings are fixed: nothing here uses them. */
function floorPlan(doc: Knotwork): Pick<CallSheet, "room"> {
  const seating = readSeating(doc);
  const tables = sharedTables(seating).sort((a, b) => a.id.localeCompare(b.id));
  if (tables.length === 0) return {};
  const room = sharedRoom(seating);
  const zones = [...room.zones].sort((a, b) => a.x - b.x || a.y - b.y || a.label.localeCompare(b.label));
  return { room: { tables, room: { ...room, zones, animate: false, markSeat: false } } };
}

/** No key when nothing is laid, or Tables has been taken away again. */
function tableSetups(doc: Knotwork): Pick<CallSheet, "setups"> {
  if (hiddenToolIds(doc).has("tables")) return {};
  const seating = readSeating(doc);
  const tables = Object.values(seating.tables).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }) || a.id.localeCompare(b.id));
  const setups = readTableSetups(doc).setups.flatMap((setup) => {
    const laid = tables.filter((table) => setup.tableIds.includes(table.id));
    const first = laid[0];
    if (!first) return [];
    // Named, not spread: where a setup was taken from, and anything added to one later, stays with the couple.
    const { id, name, cloth, place, middle } = inOurColours(setup, doc.style);
    const drawn = { id, name, ...(cloth ? { cloth } : {}), place, middle, tableIds: [] };
    // Drawn as the first of them is: its size and where its chairs go, not only its kind.
    const { type, capacity, sizeUnits, perSideSeats } = first;
    const on = { type, capacity, sizeUnits, perSideSeats, pixelsPerUnit: seating.settings.pixelsPerUnit };
    return [{ setup: drawn, tables: laid.map((table) => table.label), on, needs: needs(setup, laid.map((table) => table.capacity)) }];
  });
  return setups.length > 0 ? { setups } : {};
}
