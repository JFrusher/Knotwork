import { emptyKnotwork, migrate, type Knotwork, type SliceName } from "@jfrusher/knotwork";
import { extract } from "@/lib/library/items";
import { readSittings } from "@/lib/seating/sittings";
import { readBar, readBoxes, readTableSetups, readCeremony, readCrew, readShots, readTimeline } from "@/lib/model/slices";
import { readStyle } from "@/lib/style/style";
import type { JobLinks, LinkRef, ShotMember } from "@/lib/model/types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Tables with everyone got up from them. */
const emptied = (tables: unknown) =>
  Object.fromEntries(
    Object.entries(isRecord(tables) ? tables : {}).map(([id, table]) => {
      const t = isRecord(table) ? table : {};
      const seats = Array.isArray(t["assignedGuestIds"]) ? t["assignedGuestIds"] : [];
      return [id, { ...t, assignedGuestIds: seats.map(() => null) }];
    }),
  );

/** Roles ("the bride's mother") say what a plan needs; everything else names someone. */
const role = (member: ShotMember) => member.kind === "role";

/** A link to a person goes with the person: a template has none. */
const withoutPeople = (links: JobLinks): JobLinks => {
  const kept = (refs: LinkRef[]) => refs.filter((ref) => !["chair", "guest", "person"].includes(ref.kind));
  return { with: kept(links.with), at: kept(links.at), nextTo: kept(links.nextTo), also: kept(links.also) };
};

/**
 * A finished wedding as a plan another couple can start from: the day, the
 * room, the ceremony's shape, the boxes, the drinks, the suppliers' kinds and
 * the jobs. Every person is taken out: guests, helpers, contacts, the couple,
 * the vows, what Charis remembers and the messages waiting to go.
 *
 * shortcut: names typed into free text (a moment called "Ellie's speech") stay; the page says to read it before sharing.
 */
export function toTemplate(raw: Record<string, unknown>): Knotwork {
  const doc = migrate(raw);
  const blank = emptyKnotwork();

  const seating = isRecord(doc.seating) ? doc.seating : {};
  const crew = readCrew(doc);
  const ceremony = readCeremony(doc);
  const { lanes, blocks, outputs, styles, fonts, travel, tagDetails, day } = readTimeline(doc);

  // Every slice, so a new one is decided on before it can be shared. Only these: another app's data could name anyone.
  const slices: Record<SliceName, unknown> = {
    tools: doc.tools,
    event: blank.event,
    guests: {},
    cast: blank.cast,
    charis: blank.charis,
    outbox: blank.outbox,
    seatingBrief: blank.seatingBrief,
    // Suppliers by name, and what they charge.
    quotes: blank.quotes,
    rsvp: blank.rsvp,
    tally: blank.tally,
    site: blank.site,
    // Colours, lettering and layout only: nothing about anyone.
    style: readStyle(doc.style) ?? blank.style,
    seating: {
      ...seating,
      // An old copy of the names, the venue and the date.
      meta: {},
      // Names the venue.
      venueStock: undefined,
      tables: emptied(seating["tables"]),
      groups: {},
      subgroups: {},
      families: {},
      constraints: [],
      snapshots: [],
    },
    crew: {
      ...crew,
      teams: crew.teams.map((team) => ({
        ...team,
        phone: "",
        email: "",
        notes: "",
        cost: null,
        deposit: null,
        depositPaidOn: "",
        balanceDueOn: "",
        balancePaidOn: "",
        confirmedOn: "",
        shares: [],
        sheetNote: "",
      })),
      people: [],
      jobs: crew.jobs.map((job) => ({ ...job, personIds: [], status: "todo", dueOn: "", links: job.links && withoutPeople(job.links) })),
      budget: null,
      errandsDone: [],
      plan: [],
    },
    shots: {
      ...readShots(doc),
      sections: readShots(doc).sections.map((section) => ({
        ...section,
        shots: section.shots.map((shot) => ({ ...shot, members: shot.members.filter(role) })),
      })),
    },
    ceremony: {
      ...ceremony,
      officiant: "",
      witnesses: [],
      notes: "",
      order: ceremony.order.map((moment) => ({
        ...moment,
        members: moment.members.filter(role),
        words: moment.kind === "vows" ? "" : moment.words,
        author: moment.kind === "vows" ? "" : moment.author,
        song: moment.song ? { ...moment.song, playedBy: "" } : null,
        notes: "",
        approved: false,
      })),
      processional: ceremony.processional.map((group) => ({ ...group, members: group.members.filter(role) })),
      guestCopy: { ...ceremony.guestCopy, welcome: "", thanks: "" },
    },
    boxes: { ...readBoxes(doc), boxes: readBoxes(doc).boxes.map((box) => ({ ...box, personIds: [] })) },
    bar: { ...readBar(doc), people: null },
    // How a table is laid names nobody; the tables it was for are the template's own.
    tableSetups: readTableSetups(doc),
    sittings: { sittings: readSittings(doc).map((sitting) => ({ ...sitting, tables: emptied(sitting.tables), pins: {}, snapshots: [] })) },
    timeline: {
      lanes,
      blocks,
      outputs,
      styles,
      fonts,
      travel,
      // Which supplier does what, without who they are or how to ring them.
      tagDetails: tagDetails.map(({ tag, arrivalMin }) => ({ tag, arrivalMin })),
      day: { curfewMin: day.curfewMin },
    },
    // As the planners' library keeps them: without what was retyped for one guest.
    stationery: extract("cards", raw) ?? blank.stationery,
    day: doc.day
      ? {
          ...doc.day,
          day: { ...doc.day.day, date: "", coupleNames: "", venueName: "" },
          teams: doc.day.teams.map(({ tag, arrivalMin }) => ({ tag, arrivalMin })),
        }
      : null,
  };

  return migrate(slices);
}
