"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { KO_FI_URL } from "@/lib/support";
import { longDate } from "@/lib/dates";
import { useWords } from "@/lib/words/useWords";
import { EYEBROW } from "@/components/ui/eyebrow";
import { overall, overview } from "@/lib/model/overview";
import { Snowfall } from "./Snowfall";
import { ACCENTS, useOverviewPrefs } from "@/lib/overview/prefs";
import { ProgressRing } from "./ProgressRing";

/** Counts up to `target`, from wherever it was showing, unless the person has asked for less motion. */
function useCountUp(target: number): number {
  const [n, setN] = useState(0);
  const shown = useRef(0);
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (reduced) return;
    const from = shown.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min((now - start) / 1000, 1);
      shown.current = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      setN(shown.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);
  return reduced ? target : n;
}

/**
 * The wedding, and how long there is.
 *
 * The date is the one fact that changes what everything else means: nine months
 * out an unseated guest is a note to self, and nine days out it is a problem.
 * Putting it at the top is the cheapest way to give the rest of the page that
 * weight without saying it in words.
 *
 * Days rather than a live clock. Nothing here is decided by the hour, and a
 * ticking number would only be something to watch.
 */
export function Countdown() {
  const couple = useKnotworkStore((s) => s.doc.event.coupleNames);
  const venue = useKnotworkStore((s) => s.doc.event.venueName);
  const date = useKnotworkStore((s) => s.doc.event.date);
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const status = useKnotworkStore((s) => s.status);
  const words = useWords();
  const { accent } = useOverviewPrefs();
  const planned = useMemo(() => (status === "ready" ? overall(overview(doc, raw)) : null), [status, doc, raw]);
  const days = date ? daysTo(date) : null;
  const counted = useCountUp(days !== null && days > 0 ? days : 0);

  if (status !== "ready") {
    return <div className="h-20 animate-pulse rounded-lg bg-stone" />;
  }

  return (
    <header
      data-tour="shell.countdown"
      className="rise relative overflow-hidden rounded-2xl border border-charcoal/10 px-6 py-8 sm:px-10 sm:py-10"
      style={
        {
          "--hero-accent": ACCENTS[accent].color,
          background:
            "radial-gradient(90% 140% at 100% 0%, color-mix(in srgb, var(--hero-accent) 30%, transparent), transparent 65%), var(--color-parchment)",
        } as CSSProperties
      }
    >
      <Snowfall />
      <div aria-hidden className="drift pointer-events-none absolute -top-16 right-10 size-56 rounded-full bg-[var(--hero-accent)] opacity-25 blur-3xl" />
      <div aria-hidden className="drift pointer-events-none absolute -bottom-20 left-1/3 size-48 rounded-full bg-[var(--hero-accent)] opacity-15 blur-3xl [animation-delay:-8s]" />
      <div className="relative flex flex-wrap items-center justify-between gap-x-8 gap-y-6">
        <div className="min-w-0">
          <p className={`mb-2 text-slate ${EYEBROW}`}>{greeting()}</p>
          <h1 className="font-display text-4xl text-charcoal sm:text-6xl">{couple || "This wedding"}</h1>
          <p className="mt-3 text-lg text-slate">
            {venue && <span>{venue}</span>}
            {venue && date && <span className="px-2 text-charcoal/25">·</span>}
            {date && <span>{longDate(date, words)}</span>}
            {!venue && !date && (
              <Link
                href="/settings?tab=wedding"
                className="text-slate underline decoration-gold underline-offset-4 hover:text-charcoal"
              >
                No date or venue yet — add them
              </Link>
            )}
          </p>
          {date && !(days !== null && days >= 0) && <p className="mt-1 text-sm text-slate">{howLong(date)}</p>}
        </div>
        <div className="flex items-center gap-6">
          {days !== null && days >= 0 && (
            <p className="text-center">
              <span className="sr-only">{howLong(date!)}</span>
              {/* The last week glows, slowly; the day itself says so. */}
              <span aria-hidden className={`block font-display text-6xl leading-none text-charcoal tabular-nums sm:text-7xl ${days <= 7 ? "glow" : ""}`}>{days === 0 ? "Today" : counted}</span>
              {days > 0 && <span aria-hidden className={`mt-2 block text-slate ${EYEBROW}`}>{days === 1 ? "day" : "days"} to go</span>}
            </p>
          )}
          {planned !== null && (
            <p className="text-center">
              <ProgressRing value={planned} size={88} stroke={7}>
                <span className="text-base">{Math.round(planned * 100)}%</span>
              </ProgressRing>
              <span className="sr-only">{Math.round(planned * 100)}% planned</span>
              <span aria-hidden className={`mt-2 block text-slate ${EYEBROW}`}>planned</span>
            </p>
          )}
        </div>
      </div>
      {date && isPast(date) && (
        <p className="mt-6 text-sm text-slate">
          Congratulations. If Knotwork helped along the way,{" "}
          <a href={KO_FI_URL} className="text-charcoal underline underline-offset-2">
            a coffee on Ko-fi
          </a>{" "}
          helps keep it free for the next couple. Or{" "}
          <a href="https://github.com/JFrusher/Knotwork" className="text-charcoal underline underline-offset-2">
            a star on GitHub
          </a>
          , which helps the next couple find it.
        </p>
      )}
    </header>
  );
}

/** By the hour, so the page greets whoever opens it. */
function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** Whole days from today to `iso`, negative once it has passed, or null for a date that is not one. */
function daysTo(iso: string): number | null {
  const when = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(when.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((when.getTime() - today.getTime()) / 86_400_000);
}

/** Whether the day has been and gone: from the morning after, not the day itself. */
function isPast(iso: string): boolean {
  const when = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(when.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return when.getTime() < today.getTime();
}

/**
 * Counted in whole days from today, both directions.
 *
 * A wedding that has happened is not an error state — the plan is worth keeping
 * afterwards, for the thank-you letters and for whoever asks how it was done —
 * so the past is phrased as a fact rather than as something to fix.
 */
function howLong(iso: string): string {
  const days = daysTo(iso);
  if (days === null) return "";

  if (days === 0) return "Today.";
  if (days === 1) return "Tomorrow.";
  if (days === -1) return "Yesterday.";
  if (days > 0) return `${days} days to go.`;
  return `${Math.abs(days)} days ago.`;
}
