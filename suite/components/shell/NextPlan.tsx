"use client";

import Link from "next/link";
import { useState } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { planNext, plannedTask } from "@/lib/checklist/plan";
import { assigneeNames } from "@/lib/model/crewActions";
import { partnerNames } from "@/lib/model/partners";
import { personName, readCrew, readGuests } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import type { Readiness } from "@/lib/model/readiness";
import { longDate } from "@/lib/dates";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";

/**
 * Who does the front page's next step, and by when. It is kept as a task on the
 * Checklist, ticked there like any other.
 */
export function NextPlan({ item }: { item: Readiness }) {
  const doc = useKnotworkStore((s) => s.doc);
  const [who, setWho] = useState("");
  const [dueOn, setDueOn] = useState("");
  const stored = readCrew(doc);
  // Someone who is also a guest goes by the guest list's spelling, as on the Checklist.
  const guests = readGuests(doc);
  const crew = { ...stored, people: stored.people.map((person) => ({ ...person, name: personName(person, guests) })) };
  const task = plannedTask(crew, item.id);

  if (hiddenToolIds(doc).has("checklist")) return null;

  if (task) {
    return (
      <p className="mt-2 text-sm text-slate">
        On the{" "}
        <Link href="/checklist" className="text-charcoal underline underline-offset-2">
          Checklist
        </Link>
        : {assigneeNames(crew, task).join(", ") || "you two"}{task.dueOn ? `, by ${longDate(task.dueOn)}` : ""}.
      </p>
    );
  }

  // The couple are not in the crew until one of them is given something to do.
  const partners = partnerNames(doc.event).map((name) => name.trim()).filter((name) => name && !crew.people.some((person) => person.name === name));

  return (
    <details className="mt-2 text-sm text-slate">
      <summary className="cursor-pointer py-1.5 pointer-coarse:py-3">Who will do it, and when?</summary>
      <form
        aria-label="Plan the next step"
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const { doc: now, setSlice } = useKnotworkStore.getState();
          setSlice("crew", planNext(readCrew(now), item, who, dueOn), { label: "a plan for the next step" });
        }}
      >
        <label className="flex flex-col gap-1 text-xs">
          Who
          <select value={who} onChange={(event) => setWho(event.target.value)} className={CONTROL}>
            <option value="">Us two</option>
            {partners.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {crew.people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          Done by
          <input type="date" required value={dueOn} onChange={(event) => setDueOn(event.target.value)} className={CONTROL} />
        </label>
        <button type="submit" className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal hover:bg-gold/25">
          Add to checklist
        </button>
      </form>
    </details>
  );
}
