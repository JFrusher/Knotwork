import { migrate } from "@jfrusher/knotwork";
import { withoutContacts } from "@/lib/assistant/guard";
import { hhmm } from "@/lib/dates";
import { dayPlaces, guestName, readCrew, readGuests, readSeating } from "./slices";

/**
 * The wedding as plain text to paste into any AI: who, when, where, the guest
 * list with replies and tables, the day and the tasks. Never contact details,
 * dietary or access needs, or notes: once pasted, it is out of Knotwork's hands.
 */
export function weddingForAI(raw: unknown): string {
  const doc = migrate(raw);
  const clean = (text: string) => withoutContacts(text.trim());
  const tables = readSeating(doc).tables;
  const guests = Object.values(readGuests(doc));
  const day = [...dayPlaces(doc).values()].sort((a, b) => a.startMin - b.startMin);
  const tasks = readCrew(doc).jobs.filter((job) => job.blockId === null);
  const { coupleNames, date, venueName } = doc.event;

  return [
    "My wedding, from Knotwork (a wedding planner). Contact details, dietary needs and notes are left out.",
    "",
    `Couple: ${clean(coupleNames) || "not set"}`,
    `Date: ${date || "not set"}`,
    `Venue: ${clean(venueName) || "not set"}`,
    "",
    `Guests (${guests.length}):`,
    ...guests.map((g) => `- ${clean(guestName(g))}: ${g.rsvpStatus}${g.assignedTableId && tables[g.assignedTableId] ? `, ${clean(tables[g.assignedTableId].label)}` : ""}`),
    "",
    `The day (${day.length}):`,
    ...day.map((p) => `- ${hhmm(p.startMin)}–${hhmm(p.endMin)} ${clean(p.label)}${p.location.trim() ? ` (${clean(p.location)})` : ""}`),
    "",
    `Tasks (${tasks.length}):`,
    ...tasks.map((t) => `- [${t.status === "done" ? "x" : " "}] ${clean(t.label)}${t.dueOn ? `, due ${t.dueOn}` : ""}`),
  ].join("\n");
}
