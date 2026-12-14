"use client";

import Link from "next/link";
import { useMemo, type CSSProperties } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { checklist } from "@/lib/checklist/checklist";
import { readCrew } from "@/lib/model/slices";
import { daysUntil, todayIso } from "@/lib/dates";
import { EYEBROW } from "@/components/ui/eyebrow";

const SHOWN = 4;

function when(days: number): string {
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} late`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** The next few tasks to be done by, late ones first, as a line of dots to follow down. */
export function ComingUp() {
  const doc = useKnotworkStore((s) => s.doc);
  const today = todayIso();
  const tasks = useMemo(() => {
    const list = checklist(readCrew(doc), today);
    return [...list.overdue, ...list.comingUp].slice(0, SHOWN);
  }, [doc, today]);
  if (tasks.length === 0) return null;

  return (
    <section aria-labelledby="coming-heading" className="mt-12">
      <h2 id="coming-heading" className={`mb-4 text-slate ${EYEBROW}`}>
        Coming up
      </h2>
      <ol className="relative ml-2 border-l border-charcoal/15">
        {tasks.map((task, i) => {
          const days = daysUntil(task.dueOn, today);
          return (
            <li key={task.id} className="rise relative pl-6" style={{ "--i": i } as CSSProperties}>
              <span
                aria-hidden
                className={`absolute top-4 -left-[5px] size-2.5 rounded-full ring-4 ring-parchment ${days < 0 ? "bg-danger" : "bg-gold"}`}
              />
              <Link href="/checklist" className="flex min-h-11 items-center justify-between gap-4 py-1.5 text-charcoal hover:underline">
                <span className="min-w-0 flex-1">{task.label}</span>
                <span className={`shrink-0 text-xs ${days < 0 ? "text-danger" : "text-slate"}`}>{when(days)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
