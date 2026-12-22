import { emptyKnotwork, mergeSlice, migrate, SLICE_NAMES, type Knotwork, type SliceName } from "@jfrusher/knotwork";
import { extract } from "@/lib/library/items";
import { readBar, readBoxes, readCeremony, readCrew, readShots, readTimeline } from "@/lib/model/slices";
import type { ShotMember } from "@/lib/model/types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Roles ("the bride's mother") say what a plan needs; everything else names someone. */
const role = (member: ShotMember) => member.kind === "role";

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
  const tables = isRecord(seating["tables"]) ? seating["tables"] : {};
  const crew = readCrew(doc);
  const ceremony = readCeremony(doc);
  const { lanes, blocks, outputs, styles, fonts, travel, tagDetails, day } = readTimeline(doc);

  const slices: Array<[SliceName, unknown]> = [
    ["event", blank.event],
    ["guests", {}],
    ["cast", blank.cast],
    ["charis", blank.charis],
    ["outbox", blank.outbox],
    ["seatingBrief", blank.seatingBrief],
    ["rsvp", blank.rsvp],
    ["tally", blank.tally],
    ["site", blank.site],
    [
      "seating",
      {
        ...seating,
        // An old copy of the names, the venue and the date.
        meta: {},
        tables: Object.fromEntries(
          Object.entries(tables).map(([id, table]) => {
            const t = isRecord(table) ? table : {};
            const seats = Array.isArray(t["assignedGuestIds"]) ? t["assignedGuestIds"] : [];
            return [id, { ...t, assignedGuestIds: seats.map(() => null) }];
          }),
        ),
        groups: {},
        subgroups: {},
        families: {},
        constraints: [],
        snapshots: [],
      },
    ],
    [
      "crew",
      {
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
        })),
        people: [],
        jobs: crew.jobs.map((job) => ({ ...job, personIds: [], status: "todo", dueOn: "" })),
        budget: null,
        errandsDone: [],
        plan: [],
      },
    ],
    [
      "shots",
      {
        ...readShots(doc),
        sections: readShots(doc).sections.map((section) => ({
          ...section,
          shots: section.shots.map((shot) => ({ ...shot, members: shot.members.filter(role) })),
        })),
      },
    ],
    [
      "ceremony",
      {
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
        guestCopy: { ...ceremony.guestCopy, welcome: "" },
      },
    ],
    ["boxes", { ...readBoxes(doc), boxes: readBoxes(doc).boxes.map((box) => ({ ...box, personIds: [] })) }],
    ["bar", { ...readBar(doc), people: null }],
    ["timeline", {
      lanes,
      blocks,
      outputs,
      styles,
      fonts,
      travel,
      // Which supplier does what, without who they are or how to ring them.
      tagDetails: tagDetails.map(({ tag, arrivalMin }) => ({ tag, arrivalMin })),
      day: { curfewMin: day.curfewMin },
    }],
    // As the planners' library keeps them: without what was retyped for one guest.
    ["stationery", extract("cards", raw) ?? blank.stationery],
    [
      "day",
      doc.day
        ? {
            ...doc.day,
            day: { ...doc.day.day, date: "", coupleNames: "", venueName: "" },
            teams: doc.day.teams.map(({ tag, arrivalMin }) => ({ tag, arrivalMin })),
          }
        : null,
    ],
  ];

  // Only the slices this suite knows: another app's data could name anyone.
  const known = Object.fromEntries(SLICE_NAMES.map((name) => [name, doc[name]]));
  return migrate(slices.reduce<Record<string, unknown>>((sofar, [slice, value]) => mergeSlice(sofar, slice, value), known));
}
