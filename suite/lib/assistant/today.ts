import type { Knotwork } from "@jfrusher/knotwork";
import { dayPlaces, personName, readCrew, readGuests, type Place } from "@/lib/model/slices";

/**
 * On the day: what is happening now and what is next, with who is on each
 * job, from the run of the day. Names and all, as it is only ever shown here.
 */
export interface Moment extends Place {
  jobs: Array<{ job: string; who: string[] }>;
}

export function nowNext(doc: Knotwork, minutes: number): { now: Moment | null; next: Moment | null } {
  const crew = readCrew(doc);
  const guests = readGuests(doc);
  const people = new Map(crew.people.map((person) => [person.id, personName(person, guests)]));
  const day = [...dayPlaces(doc)]
    .sort(([, a], [, b]) => a.startMin - b.startMin)
    .map(([id, place]) => ({
      ...place,
      jobs: crew.jobs.filter((job) => job.blockId === id).map((job) => ({ job: job.label, who: job.personIds.flatMap((pid) => people.get(pid) ?? []) })),
    }));
  return {
    now: day.findLast((place) => place.startMin <= minutes && minutes < place.endMin) ?? null,
    next: day.find((place) => place.startMin > minutes) ?? null,
  };
}
