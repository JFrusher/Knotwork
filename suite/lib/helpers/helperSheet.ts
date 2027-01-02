import type { z } from "zod";
import type { Brand } from "@/lib/brand/brand";
import type { helperSheetSchema } from "./schemas";
import type { Knotwork } from "@jfrusher/knotwork";
import { formatClock } from "@/lib/minutes";
import { longDate } from "@/lib/dates";
import { runningOrder } from "@/lib/binder/binder";
import { coming, resolveMembers } from "@/lib/cast/resolve";
import { neededAt, whereBy } from "@/lib/boxes/view";
import { otherSeats } from "@/lib/model/seats";
import { dayPlaces, readBoxes, readCast, readCrew, readGuests, readSeating, readShots } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { viewLinks } from "@/lib/model/jobLinks";
import { sharedRoom, sharedTables } from "@/lib/share/snapshot";

/**
 * One day-of helper's sheet: what their link shows. The run of the day, their
 * jobs and their team's (tasks before the day included), the boxes, the group shots with the names in each,
 * and the crew's numbers.
 *
 * Built field by field from what a helper needs, never by copying a slice, so
 * nothing new on a guest or a job can arrive here by accident. Never in it:
 * anyone's dietary needs, a guest's email, the guest list, who sits where
 * (bar a guest or chair the couple linked a job to), money, notes, or anyone else's
 * Checklist tasks.
 */
export type HelperSheet = z.infer<typeof helperSheetSchema>;

const span = (startMin: number, endMin: number) => `${formatClock(startMin)}–${formatClock(endMin)}`;

export function helperSheet(doc: Knotwork, personId: string, brand: Brand | null): HelperSheet | null {
  const crew = readCrew(doc);
  const person = crew.people.find((entry) => entry.id === personId);
  if (!person) return null;
  const teamName = new Map(crew.teams.map((team) => [team.id, team.name]));
  const personName = new Map(crew.people.map((entry) => [entry.id, entry.name]));
  const hidden = hiddenToolIds(doc);
  const others = otherSeats(doc);
  const day = runningOrder(doc);
  const blocks = new Map(day.map((block) => [block.id, block]));

  const mine = crew.jobs.filter(
    (job) => job.personIds.includes(personId) || (person.teamId !== null && job.teamId === person.teamId),
  );
  const who = (job: (typeof mine)[number]) => [
    ...(job.teamId ? [teamName.get(job.teamId) ?? ""] : []),
    ...job.personIds.map((id) => personName.get(id) ?? ""),
  ].filter(Boolean);
  const linked = (job: (typeof mine)[number]) => {
    // Something since deleted is the couple's to fix, not the helper's to read about.
    const found = viewLinks(doc, job.links).flatMap(({ slot, ref, found }) => {
      if (!found) return [];
      // A guest the job is about sits somewhere else at dinner.
      const also = ref.kind === "guest" || ref.kind === "chair" ? others.get(ref.ref) : undefined;
      return [{ slot, ...found, detail: [found.detail, also].filter(Boolean).join(" · ") }];
    });
    if (found.length === 0) return undefined;
    return {
      things: found.map(({ slot, label, detail, kind }) => ({ slot, label, detail: (kind === "box" && hidden.has("boxes")) || (kind === "setup" && hidden.has("tables")) ? "" : detail })),
      spots: [...new Map(found.flatMap(({ spot }) => (spot ? [[`${spot.tableId}:${spot.seat}`, spot] as const] : []))).values()],
      area: found.some((entry) => entry.kind === "zone"),
    };
  };
  const onTheDay = mine
    .filter((job) => job.blockId !== null && blocks.has(job.blockId))
    .sort((a, b) => blocks.get(a.blockId!)!.startMin - blocks.get(b.blockId!)!.startMin)
    .map((job) => {
      const block = blocks.get(job.blockId!)!;
      return { id: job.id, label: job.label, when: span(block.startMin, block.endMin), where: block.location, who: who(job), links: linked(job) };
    });
  const before = mine
    .filter((job) => job.blockId === null)
    .map((job) => ({ id: job.id, label: job.label, when: job.dueOn ? `By ${longDate(job.dueOn)}` : "Before the day", where: "", who: who(job), links: linked(job) }));

  const places = dayPlaces(doc);
  const boxes = hidden.has("boxes")
    ? []
    : readBoxes(doc).boxes.map((box) => {
        const { place, lost } = neededAt(box, places);
        return {
          number: box.number,
          name: box.name,
          where: whereBy(place, lost),
          items: box.items.map((item) => (item.quantity > 1 ? `${item.label} × ${item.quantity}` : item.label)),
          takenBy: box.personIds.map((id) => personName.get(id) ?? "").filter(Boolean),
        };
      });

  const guests = readGuests(doc);
  const seating = readSeating(doc);
  const cast = readCast(doc);
  const shots = hidden.has("group-shots")
    ? []
    : readShots(doc).sections.map((section) => ({
        section: section.name,
        shots: section.shots.map((shot) => {
          const resolved = resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, doc.event);
          return { id: shot.id, label: resolved.label, names: coming(resolved.people).map((p) => p.name) };
        }),
      }));

  // The crew's own numbers, typed into Delegation for the day. A crew person
  // who is also a guest is reached by the number typed here, never through
  // their guest entry. One entry per number, the first name it is known by.
  const seen = new Set<string>();
  const numbers = [
    ...crew.teams.map((team) => ({ name: team.name, role: team.tag ?? "Supplier", phone: team.phone })),
    ...crew.people.map((entry) => ({ name: entry.name, role: (entry.teamId && teamName.get(entry.teamId)) || "Crew", phone: entry.phone })),
  ].filter((contact) => {
    const digits = contact.phone.replace(/\D/g, "");
    if (digits === "" || seen.has(digits)) return false;
    seen.add(digits);
    return true;
  });

  // The floor plan goes only where a job has something on it to show.
  const inRoom = mine.some((job) => viewLinks(doc, job.links).some(({ found }) => found && (found.spot || found.kind === "zone")));

  return {
    ...(brand ? { plannedBy: brand } : {}),
    // The chair is always marked here: the couple linked it for this helper, whatever the guest link shows.
    ...(inRoom ? { room: { tables: sharedTables(seating), room: { ...sharedRoom(seating), markSeat: true } } } : {}),
    wedding: { names: doc.event.coupleNames, date: doc.event.date, venue: doc.event.venueName },
    helper: { name: person.name, team: (person.teamId && teamName.get(person.teamId)) || "" },
    day: day.map((block) => ({ label: block.label, when: span(block.startMin, block.endMin), where: block.location })),
    jobs: [...onTheDay, ...before],
    boxes,
    shots,
    crew: numbers,
  };
}
