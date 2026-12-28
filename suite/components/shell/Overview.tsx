"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { AlertTriangle, ArrowRight, Check, Link2, Palette, SlidersHorizontal, Sparkles } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import type { Readiness } from "@/lib/model/readiness";
import { overview, type Area, type AreaId } from "@/lib/model/overview";
import { GUESTS, TOOLS, type Tab } from "@/lib/tools";
import { readStyle } from "@/lib/style/style";
import { useSay } from "@/lib/words/useWords";
import { SignInFailed } from "./SignInFailed";
import { TakeTheTour } from "./TourButtons";
import { useWideScreen, worksOnAPhone } from "./LandscapeGate";
import { EYEBROW } from "@/components/ui/eyebrow";
import { ACCENTS, setOverviewPrefs, useOverviewPrefs, type AccentId } from "@/lib/overview/prefs";
import { ProgressRing } from "./ProgressRing";
import { Waiting } from "./Waiting";
import { SharedFiles } from "./SharedFiles";
import { Questions } from "@/components/shell/Questions";
import { SignOff } from "./SignOff";
import { InvitePartner } from "./InvitePartner";
import { SinceLast } from "@/components/charis/SinceLast";
import { nextSteps } from "@/lib/model/nextSteps";
import { NextPlan } from "./NextPlan";

/** Where each area is worked on, and how it is drawn. */
const PLACES = { guests: GUESTS, ...Object.fromEntries(TOOLS.map((tool) => [tool.id, tool])) } as Record<AreaId, Tab>;

/** Where a link would only say "needs a wider screen" on a phone. */
const WIDE_ONLY = new Set<string>(TOOLS.filter((tool) => !worksOnAPhone(tool.href)).map((tool) => tool.href));

/** Said in place of the action when the screen cannot open where it leads. */
export const ON_A_LAPTOP = "On a laptop or tablet";

/** Whether this item can be done on the screen it is read on. */
export function useDoableHere(item: { href: string }): boolean {
  return useWideScreen() || !WIDE_ONLY.has(item.href);
}

/**
 * The wedding's state: the one thing to do next, how far along each part is,
 * and what else is left.
 *
 * It replaced a grid of the five tools, which repeated the header, and four
 * bare counts. The next step is the one loud thing on the page — a blocking
 * problem before an advisory one, and otherwise What is left's own order —
 * and the rest of the list is quiet below, so nothing is lost by leading with
 * one.
 */
export function Overview() {
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const status = useKnotworkStore((s) => s.status);
  const savedAt = useKnotworkStore((s) => s.savedAt);
  const onAccount = useKnotworkStore((s) => s.weddingId !== null && s.cloudStatus !== "disabled");

  const { items, all } = useMemo(() => nextSteps(doc, raw), [doc, raw]);
  const everyArea = useMemo(() => overview(doc, raw), [doc, raw]);
  const prefs = useOverviewPrefs();
  const [customising, setCustomising] = useState(false);
  const areas = everyArea.filter((area) => !prefs.hidden.includes(area.id));

  if (status !== "ready") return <div className="mt-10 h-40 animate-pulse rounded-lg bg-stone" />;

  const [next, ...rest] = items;

  return (
    <>
      <SignInFailed />

      <section aria-label="Next" className="mt-8">
        {next ? <NextStep item={next} /> : all.length > 0 ? null : <NothingLeft />}
        {/* The overdue tasks are the Checklist itself: nothing to add to it. */}
        {next && next.id !== "tasks-overdue" ? <NextPlan key={next.id} item={next} /> : null}
      </section>

      {/* What someone is waiting on stays above the figures; what is only there to be found does not. */}
      <SignOff />
      <Questions />
      <SinceLast seenKey="frontSeen" partnerOnly />
      <Waiting />

      <section aria-labelledby="areas-heading" className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="areas-heading" className={`text-slate ${EYEBROW}`}>
            Where things stand
          </h2>
          <button
            type="button"
            aria-expanded={customising}
            aria-controls="customise-panel"
            onClick={() => setCustomising(!customising)}
            className="flex min-h-11 items-center gap-1.5 rounded px-2 text-xs text-slate hover:text-charcoal"
          >
            <SlidersHorizontal size={14} aria-hidden />
            Customise
          </button>
        </div>
        {customising ? <Customise areas={everyArea} /> : null}
        <ul data-tour="shell.areas" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
          {areas.map((area, i) => (
            <AreaCard key={area.id} area={area} index={i} />
          ))}
        </ul>
        <p className="mt-5 text-xs text-slate">
          {savedAt
            ? `Saved to this browser at ${new Date(savedAt).toLocaleTimeString()}.`
            : "Saved to this browser as you work."}{" "}
          {onAccount
            ? "Settings shows whether your account is up to date."
            : "Export a backup from Settings — it is the only copy that survives clearing the browser."}
        </p>
        <TakeTheTour />
      </section>

      <Wins areas={everyArea} />

      <details className="mt-8 rounded-lg border border-charcoal/10 bg-stone/60 px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm text-charcoal">
          Set up and share <span className="text-slate">· invites, your style, shared files and links</span>
        </summary>
        <div className="pb-4">
          <InvitePartner />
          <OurStyleLink saved={readStyle(doc.style) !== null} />
          <SharedFiles />
          <p className="mt-3 text-sm text-slate">
            <Link href="/settings?tab=links" className="flex min-h-11 w-fit items-center gap-1.5 text-charcoal underline underline-offset-4">
              <Link2 size={14} aria-hidden />
              Your private links, and which are on
            </Link>
          </p>
        </div>
      </details>

      {rest.length > 0 && !prefs.hideLeft ? (
        <section aria-labelledby="left-heading" className="mt-12">
          <h2 id="left-heading" className={`mb-4 text-slate ${EYEBROW}`}>
            Also left
          </h2>
          <ul className="flex flex-col gap-2">
            {rest.map((item) => (
              <li key={item.id}>
                <LeftRow item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** Into the Designs window at Our style, which needs the width Stationery does. */
function OurStyleLink({ saved }: { saved: boolean }) {
  const label = saved ? "Change our style" : "Make our style";
  const wide = useWideScreen();
  const say = useSay();
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-slate">
      {wide ? (
        <Link href="/stationery?designs=style" className="flex min-h-11 items-center gap-1.5 rounded border border-charcoal/15 px-3 text-charcoal hover:border-charcoal/40">
          <Palette size={14} aria-hidden />
          {label}
        </Link>
      ) : (
        <span className="flex min-h-11 items-center">{label}: on a laptop or tablet.</span>
      )}
      <span>{say("Colours and lettering for your website and cards.")}</span>
    </p>
  );
}


/** What is finished, said as a win: an area whose measure has reached all of it. */
function Wins({ areas }: { areas: Area[] }) {
  const done = areas.filter((area) => area.progress === 1);
  if (done.length === 0) return null;
  return (
    <ul aria-label="Finished" className="mt-6 flex flex-wrap gap-2">
      {done.map((area, i) => (
        <li
          key={area.id}
          className="rise flex items-center gap-1.5 rounded-full border border-gold/50 bg-parchment px-3 py-1 text-sm text-charcoal"
          style={{ "--i": i } as CSSProperties}
        >
          <Sparkles size={14} aria-hidden className="text-gold" />
          {PLACES[area.id].name} done
        </li>
      ))}
    </ul>
  );
}

function NextStep({ item }: { item: Readiness }) {
  const blocking = item.severity === "blocking";
  const className = `group flex items-center gap-4 rounded-lg border-2 bg-parchment px-5 py-4 transition ${
    blocking ? "border-danger/60 hover:border-danger" : "border-gold/60 hover:border-gold"
  }`;
  const message = (
    <span className="min-w-0 flex-1">
      <span className={`block text-slate ${EYEBROW}`}>Next</span>
      <span className="mt-1 block text-lg text-charcoal">{item.message}</span>
    </span>
  );
  // On a phone, a link to a wide tool opened a page saying it needs a wider
  // screen: the one loud thing on the overview was a dead end.
  if (!useDoableHere(item)) {
    return (
      <div data-tour="shell.next" className={className}>
        {message}
        <span className="shrink-0 text-sm text-slate">{ON_A_LAPTOP}</span>
      </div>
    );
  }
  return (
    <Link href={item.href} data-tour="shell.next" className={className}>
      {message}
      <span className="flex shrink-0 items-center gap-1 rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal group-hover:border-charcoal/40">
        {item.action}
        <ArrowRight size={14} aria-hidden />
      </span>
    </Link>
  );
}

function NothingLeft() {
  return (
    <p
      data-tour="shell.next"
      className="flex items-center gap-2 rounded border border-ok/40 bg-ok-soft px-4 py-3 text-sm text-charcoal"
    >
      <Check size={16} className="shrink-0 text-ok" aria-hidden />
      Nothing left that spans the tools. Each one will tell you about its own work.
    </p>
  );
}

function LeftRow({ item }: { item: Readiness }) {
  const blocking = item.severity === "blocking";
  const className = `group flex items-center gap-3 rounded border px-4 py-3 transition ${
    blocking
      ? "border-danger/40 bg-danger-soft hover:border-danger"
      : "border-charcoal/10 bg-stone/50 hover:border-charcoal/25"
  }`;
  const message = (
    <>
      <AlertTriangle size={16} aria-hidden className={`shrink-0 ${blocking ? "text-danger" : "text-slate"}`} />
      <span className="min-w-0 flex-1 text-sm text-charcoal">{item.message}</span>
    </>
  );
  if (!useDoableHere(item)) {
    return (
      <div className={className}>
        {message}
        <span className="shrink-0 text-xs text-slate">{ON_A_LAPTOP}</span>
      </div>
    );
  }
  return (
    <Link href={item.href} className={className}>
      {message}
      <span className="hidden shrink-0 items-center gap-1 text-xs text-slate group-hover:text-charcoal sm:flex">
        {item.action}
        <ArrowRight size={13} aria-hidden />
      </span>
    </Link>
  );
}

function AreaCard({ area, index }: { area: Area; index: number }) {
  const place = PLACES[area.id];
  return (
    <li className="rise" style={{ "--i": index } as CSSProperties}>
      <Link
        href={place.href}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty("--mx", `${event.clientX - box.left}px`);
          event.currentTarget.style.setProperty("--my", `${event.clientY - box.top}px`);
        }}
        className={`${place.tokens} spot flex h-full items-start justify-between gap-3 rounded-xl border border-charcoal/10 bg-parchment p-3 sm:p-4 transition duration-300 hover:-translate-y-0.5 hover:border-gold hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0`}
      >
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-sm text-slate">
            <place.icon size={16} aria-hidden className="text-[var(--accent-bright)]" />
            {place.name}
          </span>
          {/* Lato, not Marcellus: the display face draws 1 and 0 like I and O. */}
          <span className="mt-2 block text-lg text-charcoal tabular-nums sm:text-2xl">{area.summary}</span>
          {area.detail ? <span className="mt-1 block text-xs text-slate">{area.detail}</span> : null}
        </span>
        {/* The figures say it in words; the ring is for the eye. */}
        {area.progress !== null ? (
          <span className="max-sm:hidden">
            <ProgressRing value={area.progress} size={44} stroke={5} />
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/** Which cards, and which colour: kept on this device, so a partner can have it their way. */
function Customise({ areas }: { areas: Area[] }) {
  const { accent, hidden, hideLeft } = useOverviewPrefs();
  const toggle = (id: string) =>
    setOverviewPrefs({ hidden: hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id] });
  return (
    <div id="customise-panel" className="rise mb-4 rounded-xl border border-charcoal/10 bg-stone/60 p-4">
      <p className={`text-slate ${EYEBROW}`}>Colour</p>
      <div role="group" aria-label="Colour" className="mt-2 flex flex-wrap gap-2">
        {(Object.keys(ACCENTS) as AccentId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={accent === id}
            onClick={() => setOverviewPrefs({ accent: id })}
            className={`flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm text-charcoal ${
              accent === id ? "border-charcoal" : "border-charcoal/15 hover:border-charcoal/40"
            }`}
          >
            <span aria-hidden className="size-4 rounded-full" style={{ background: ACCENTS[id].color }} />
            {ACCENTS[id].name}
          </button>
        ))}
      </div>
      <p className={`mt-4 text-slate ${EYEBROW}`}>Show</p>
      <div className="mt-2 flex flex-wrap gap-x-5">
        {areas.map((area) => (
          <label key={area.id} className="flex min-h-11 items-center gap-2 text-sm text-charcoal">
            <input type="checkbox" checked={!hidden.includes(area.id)} onChange={() => toggle(area.id)} />
            {PLACES[area.id].name}
          </label>
        ))}
        <label className="flex min-h-11 items-center gap-2 text-sm text-charcoal">
          <input type="checkbox" checked={!hideLeft} onChange={() => setOverviewPrefs({ hideLeft: !hideLeft })} />
          Also left
        </label>
      </div>
    </div>
  );
}
