"use client";

import Link from "next/link";
import { useMemo, type CSSProperties } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { checklist } from "@/lib/checklist/checklist";
import { readCrew } from "@/lib/model/slices";
import { daysUntil, todayIso } from "@/lib/dates";
import { useSyncPanel } from "./syncPanel";
import { EYEBROW } from "@/components/ui/eyebrow";

const TASKS_SHOWN = 4;

function when(days: number): string {
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} late`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

interface Row {
  key: string;
  label: string;
  note: string;
  /** Something is stopped or late. */
  urgent: boolean;
  /** Where it is dealt with: a page, or something to open here. */
  to: string | (() => void);
}

/**
 * Everything that waits on the couple, in one list: what two people changed at
 * once, replies to accept, and the next tasks, late ones first.
 */
export function Waiting() {
  const doc = useKnotworkStore((s) => s.doc);
  const clashes = useKnotworkStore((s) => s.cloudConflicts.length);
  const replies = useRsvpLinks((s) => s.answers.filter((answer) => answer.appliedAt === null).length);
  const repliesProblem = useRsvpLinks((s) => (s.links === undefined ? s.problem : null));
  const openSync = useSyncPanel((s) => s.show);
  const today = todayIso();
  const tasks = useMemo(() => {
    const list = checklist(readCrew(doc), today);
    return [...list.overdue, ...list.comingUp].slice(0, TASKS_SHOWN);
  }, [doc, today]);

  const rows: Row[] = [];
  if (clashes > 0)
    rows.push({ key: "clashes", label: "You both changed the same thing", note: "Choose which to keep", urgent: true, to: openSync });
  if (repliesProblem)
    rows.push({ key: "replies", label: `Replies could not be checked: ${repliesProblem}`, note: "Guests", urgent: true, to: "/guests" });
  if (replies > 0)
    rows.push({ key: "replies", label: replies === 1 ? "1 reply waiting" : `${replies} replies waiting`, note: "Look and accept", urgent: false, to: "/guests" });
  for (const task of tasks) {
    const days = daysUntil(task.dueOn, today);
    rows.push({ key: task.id, label: task.label, note: when(days), urgent: days < 0, to: "/checklist" });
  }
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="waiting-heading" className="mt-12">
      <h2 id="waiting-heading" className={`mb-4 text-slate ${EYEBROW}`}>
        Waiting for you
      </h2>
      <ol className="relative ml-2 border-l border-charcoal/15">
        {rows.map((row, i) => {
          const content = (
            <>
              <span className="min-w-0 flex-1">{row.label}</span>
              <span className={`shrink-0 text-xs ${row.urgent ? "text-danger" : "text-slate"}`}>{row.note}</span>
            </>
          );
          const className = "flex min-h-11 w-full items-center justify-between gap-4 py-1.5 text-left text-charcoal hover:underline";
          return (
            <li key={row.key} className="rise relative pl-6" style={{ "--i": i } as CSSProperties}>
              <span
                aria-hidden
                className={`absolute top-4 -left-[5px] size-2.5 rounded-full ring-4 ring-parchment ${row.urgent ? "bg-danger" : "bg-gold"}`}
              />
              {typeof row.to === "string" ? (
                <Link href={row.to} className={className}>
                  {content}
                </Link>
              ) : (
                <button type="button" onClick={row.to} className={className}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
