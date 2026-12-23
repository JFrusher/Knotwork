"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { changedSinceConfirmed, useSupplierLinks } from "@/lib/suppliers/links";
import { useGuestLink } from "@/lib/share/guestLink";
import { useSiteLink } from "@/lib/site/link";
import { reportError } from "@/lib/sentry/report";
import type { OutOfDate } from "@/apps/stationery/state/store";
import { checklist } from "@/lib/checklist/checklist";
import { readCrew } from "@/lib/model/slices";
import { daysUntil, todayIso } from "@/lib/dates";
import { useSyncPanel } from "./syncPanel";
import { useWideScreen, worksOnAPhone } from "./LandscapeGate";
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

/** What printed pieces have changed since. Stationery's code is only fetched once something has been printed. */
function useOutOfDate(): { pieces: OutOfDate[]; problem: boolean } {
  const raw = useKnotworkStore((s) => s.raw);
  const replyLinks = useRsvpLinks((s) => s.links);
  const seatLink = useGuestLink((s) => s.link);
  const siteLink = useSiteLink((s) => s.link);
  const [found, setFound] = useState<{ pieces: OutOfDate[]; problem: boolean }>({ pieces: [], problem: false });
  useEffect(() => {
    const stationery = raw["stationery"] as { pieces?: { printed?: unknown }[] } | undefined;
    if (!stationery?.pieces?.some((piece) => piece.printed)) return setFound({ pieces: [], problem: false });
    let gone = false;
    import("@/apps/stationery/state/store")
      .then(({ changedSincePrinted }) => changedSincePrinted(useKnotworkStore.getState()))
      .then((pieces) => !gone && setFound({ pieces, problem: false }))
      .catch((cause: unknown) => {
        reportError(cause, "checking printed pieces");
        if (!gone) setFound({ pieces: [], problem: true });
      });
    return () => {
      gone = true;
    };
  }, [raw, replyLinks, seatLink, siteLink]);
  return found;
}

/**
 * Everything that waits on the couple, in one list: what two people changed at
 * once, replies to accept, what a later change made out of date, and the next
 * tasks, late ones first.
 */
export function Waiting() {
  const doc = useKnotworkStore((s) => s.doc);
  const clashes = useKnotworkStore((s) => s.cloudConflicts.length);
  const replies = useRsvpLinks((s) => s.answers.filter((answer) => answer.appliedAt === null).length);
  const repliesProblem = useRsvpLinks((s) => (s.links === undefined ? s.problem : null));
  const openSync = useSyncPanel((s) => s.show);
  const supplierLinks = useSupplierLinks((s) => s.links);
  const wide = useWideScreen();
  const printed = useOutOfDate();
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
  if (printed.problem)
    rows.push({ key: "printed", label: "Your printed cards could not be checked for changes", note: "Stationery", urgent: true, to: "/stationery" });
  for (const piece of printed.pieces) {
    const label = piece.changed > 0 ? `${piece.name}: ${piece.changed} changed since you printed` : `${piece.name}: ${piece.gone} printed and no longer needed`;
    rows.push({ key: `printed-${piece.pieceId}`, label, note: "Print them", urgent: false, to: `/stationery?piece=${piece.pieceId}` });
  }
  for (const link of supplierLinks?.filter(changedSinceConfirmed) ?? []) {
    const team = readCrew(doc).teams.find((t) => t.id === link.teamId);
    // A supplier just removed: their link is coming down.
    if (team) rows.push({ key: `supplier-${link.teamId}`, label: `${team.name}: their sheet has changed since they confirmed`, note: "Tell them", urgent: false, to: "/delegation" });
  }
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
          const blocked = !wide && typeof row.to === "string" && !worksOnAPhone(row.to.split("?")[0]!);
          const content = (
            <>
              <span className="min-w-0 flex-1">{row.label}</span>
              <span className={`shrink-0 text-xs ${row.urgent ? "text-danger" : "text-slate"}`}>{blocked ? "On a laptop or tablet" : row.note}</span>
            </>
          );
          const className = "flex min-h-11 w-full items-center justify-between gap-4 py-1.5 text-left text-charcoal hover:underline";
          return (
            <li key={row.key} className="rise relative pl-6" style={{ "--i": i } as CSSProperties}>
              <span
                aria-hidden
                className={`absolute top-4 -left-[5px] size-2.5 rounded-full ring-4 ring-parchment ${row.urgent ? "bg-danger" : "bg-gold"}`}
              />
              {blocked ? (
                <p className={className.replace(" hover:underline", "")}>{content}</p>
              ) : typeof row.to === "string" ? (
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
