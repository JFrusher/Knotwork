"use client";

import Link from "next/link";
import { PlannedBy } from "@/components/brand/PlannedBy";
import { GuestRoom } from "@/components/share/GuestRoom";
import { useEffect, useState, type ReactNode } from "react";
import { StayConnected } from "./StayConnected";
import { CalendarPlus, Check } from "lucide-react";
import { calendarFile, slug, type CalendarEvent } from "@/apps/timeline/render/ics/calendar";
import { Button } from "@/components/ui/controls";
import { download } from "@/lib/data/file";
import { localDay, longDate } from "@/lib/dates";
import { formatClock } from "@/lib/minutes";
import { importShareKey, unseal } from "@/lib/share/crypto";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import type { SealedSheet } from "@/lib/suppliers/store";
import { reportError, reportProblem } from "@/lib/sentry/report";
import { SheetCharis } from "./SheetCharis";
import { SheetSetups } from "./SheetSetups";

const dayOf = (at: string) => longDate(localDay(new Date(at)));

/** `mine`: the ids of the parts this supplier is in, to mark within the whole day. */
function Parts({ parts, mine }: { parts: CalendarEvent[]; mine?: Set<string> }) {
  return (
    <ol className="divide-y divide-charcoal/10">
      {parts.map((part) => (
        <li key={part.id} className="flex gap-4 py-2">
          <span className="w-28 shrink-0 text-charcoal tabular-nums">
            {formatClock(part.startMin)}
            {part.endMin > part.startMin ? `–${formatClock(part.endMin)}` : null}
          </span>
          <span>
            <span className="block text-charcoal">
              {part.label}
              {mine?.has(part.id) ? <span className="ml-2 rounded-full border border-gold px-2 text-xs text-charcoal">You</span> : null}
            </span>
            {part.location ? <span className="block text-sm text-slate">{part.location}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The page a supplier's link opens: their own call sheet, and a button that
 * tells whoever sent it that they have it.
 *
 * As the guests' page: the key is in the URL fragment, which opening it never
 * sends to a server. The couple's account keeps a copy to republish with.
 *
 * The same sheet is the business side's day view, opened with the key the
 * supplier's account keeps (`shareKey`): no fragment, and none of the page's
 * invitations to join. `above` is what that side adds about this wedding.
 */
export function SupplierSheet({ token, charis, shareKey, above }: { token: string; charis: boolean; shareKey?: string; above?: (sheet: CallSheet) => ReactNode }) {
  const onBusiness = shareKey !== undefined;
  // The business layout already has the page's one `main`.
  const Frame = onBusiness ? "div" : "main";
  const [sheet, setSheet] = useState<CallSheet | null>(null);
  const [publishedAt, setPublishedAt] = useState("");
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notConfirmed, setNotConfirmed] = useState<string | null>(null);
  const [reads, setReads] = useState(0);

  useEffect(() => {
    let live = true;
    // Read again after a change: the sheet already on the screen stays there if that fails.
    const failed = (said: string) =>
      reads > 0 ? setNotConfirmed("This has changed, but the new details could not be opened. Press Confirm to try again.") : setProblem(said);

    void (async () => {
      // Read before anything else touches the URL. `location.hash` is the only
      // place this key ever exists.
      const key = shareKey ?? new URLSearchParams(window.location.hash.slice(1)).get("k");
      if (!key) {
        setProblem("This link is missing the part after the # that unlocks it. Copy the whole link.");
        return;
      }
      try {
        const response = await fetch(`/api/suppliers/${token}`);
        if (!response.ok) {
          reportProblem(`supplier link not live: ${response.status}`);
          if (response.status === 404) setProblem("This link is not live. Ask whoever sent it for a new one.");
          else failed("This link could not be opened just now. Try again in a moment.");
          return;
        }
        const sealed = (await response.json()) as SealedSheet;
        const opened = (await unseal(await importShareKey(key), sealed)) as CallSheet;
        if (!live) return;
        setSheet(opened);
        setPublishedAt(sealed.publishedAt);
        setConfirmedAt(sealed.confirmedAt);
      } catch (cause) {
        reportError(cause, "opening a supplier link");
        if (live) failed(shareKey ? "This wedding could not be opened. Try again in a moment." : "This link could not be opened. Copy the whole link and try again.");
      }
    })();

    return () => {
      live = false;
    };
  }, [token, reads, shareKey]);

  const confirm = async () => {
    setConfirming(true);
    try {
      const response = await fetch(`/api/suppliers/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publishedAt }),
      });
      const body = (await response.json().catch(() => null)) as { confirmedAt?: string; error?: string } | null;
      if (!response.ok || !body?.confirmedAt) {
        setNotConfirmed(body?.error ?? "That did not go through. Try again in a moment.");
        // Changed since this page was opened: show what it says now.
        if (response.status === 409) setReads((times) => times + 1);
        return;
      }
      setNotConfirmed(null);
      setConfirmedAt(body.confirmedAt);
    } catch (cause) {
      reportError(cause, "confirming a supplier sheet");
      setNotConfirmed("That did not go through. Try again in a moment.");
    } finally {
      setConfirming(false);
    }
  };

  if (problem) {
    return (
      <Frame className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="mb-3 text-2xl">{onBusiness ? "This wedding did not open" : "Not this link"}</h1>
        <p className="text-slate">{problem}</p>
      </Frame>
    );
  }

  if (!sheet) {
    return (
      <Frame className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-slate">Opening…</p>
      </Frame>
    );
  }

  // A sheet sealed before calendars were carried has none until the couple's app republishes it.
  const parts = sheet.calendar?.events ?? [];
  // With the whole day shared, the business view marks their parts in it instead of listing them twice.
  const marked = onBusiness && sheet.wholeDay && sheet.wholeDay.length > 0 ? new Set(parts.map((part) => part.id)) : undefined;
  const confirmedOn = confirmedAt === null ? null : dayOf(confirmedAt);
  const confirmedCurrent = confirmedAt !== null && Date.parse(confirmedAt) >= Date.parse(publishedAt);

  return (
    <Frame className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
      {sheet.plannedBy ? <PlannedBy brand={sheet.plannedBy} /> : null}
      <header className="mb-8">
        <p className="text-sm text-slate">For {sheet.supplier}</p>
        <h1 className="font-display text-3xl text-charcoal sm:text-4xl">{sheet.wedding.names || "The wedding"}</h1>
        <p className="mt-1 text-slate">
          {[sheet.wedding.venue, sheet.wedding.date ? longDate(sheet.wedding.date) : ""].filter(Boolean).join(" · ")}
        </p>
      </header>

      {above?.(sheet)}

      <section aria-labelledby="arrive" className="mb-6">
        <h2 id="arrive" className="text-lg text-charcoal">
          Arrive
        </h2>
        <p className="text-2xl text-charcoal tabular-nums">{sheet.arrival || "Not set yet"}</p>
        {sheet.people.length > 0 ? <p className="text-sm text-slate">Named: {sheet.people.join(", ")}</p> : null}
      </section>

      {/* Sealed by whoever shared it, so only text is drawn. */}
      {typeof sheet.note === "string" ? (
        <section aria-labelledby="note" className="mb-6">
          <h2 id="note" className="text-lg text-charcoal">
            A note for you
          </h2>
          <p className="whitespace-pre-line text-charcoal">{sheet.note}</p>
        </section>
      ) : null}

      <section aria-labelledby="day" className="mb-6">
        <h2 id="day" className="text-lg text-charcoal">
          On the day
        </h2>
        {sheet.jobs.length === 0 ? (
          parts.length === 0 ? <p className="text-sm text-slate">Nothing on the running order for you yet.</p> : null
        ) : (
          <ol className="divide-y divide-charcoal/10">
            {sheet.jobs.map((job) => (
              <li key={`${job.when}-${job.label}`} className="flex gap-4 py-2">
                <span className="w-28 shrink-0 text-charcoal tabular-nums">{job.when}</span>
                <span>
                  <span className="block text-charcoal">{job.label}</span>
                  <span className="block text-sm text-slate">{[job.during, job.where].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
        {parts.length > 0 && !marked ? (
          <>
            <h3 className="mt-3 text-sm text-slate">The parts of the day you are in</h3>
            <Parts parts={parts} />
          </>
        ) : null}
        {parts.length > 0 && sheet.wedding.date ? (
          <div className="mt-3">
            <Button
              icon={CalendarPlus}
              onClick={() =>
                download(
                  `${slug(sheet.calendar.couple) || "wedding"}-${slug(sheet.calendar.tagLabel) || "day"}.ics`,
                  calendarFile(sheet.calendar, sheet.wedding.date, new Date()), "text/calendar;charset=utf-8")
              }
            >
              Add to calendar
            </Button>
          </div>
        ) : null}
      </section>

      {sheet.numbers ? (
        <section aria-labelledby="numbers" className="mb-6">
          <h2 id="numbers" className="text-lg text-charcoal">
            Numbers
          </h2>
          <p className="text-2xl text-charcoal tabular-nums">{sheet.numbers.coming} {sheet.numbers.coming === 1 ? "guest" : "guests"}</p>
          <p className="text-sm text-slate">Everyone on the guest list who has not said no, evening-only guests aside.</p>
          {sheet.numbers.children ? <p className="text-sm text-slate">Including {sheet.numbers.children} {sheet.numbers.children === 1 ? "child" : "children"}.</p> : null}
          {sheet.numbers.toReply > 0 ? <p className="text-sm text-slate">Including {sheet.numbers.toReply} still to reply.</p> : null}
          <ul className="divide-y divide-charcoal/10">
            {sheet.numbers.courses.map(({ course, count }) => (
              <li key={course} className="flex justify-between gap-4 py-2">
                <span className="text-charcoal">{course}</span>
                <span className="text-charcoal tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* The first sitting, then any further ones, each under its own name. */}
      <SittingView id="diets" diets={sheet.diets} room={sheet.room} />
      {(sheet.sittings ?? []).map((sitting, index) => (
        <SittingView key={index} id={`diets-${index}`} name={sitting.name} diets={sitting.diets} room={sitting.room} />
      ))}

      {sheet.setups ? <SheetSetups setups={sheet.setups} /> : null}

      {sheet.wholeDay && sheet.wholeDay.length > 0 ? (
        <section aria-labelledby="whole-day" className="mb-6">
          <h2 id="whole-day" className="text-lg text-charcoal">
            The whole day
          </h2>
          <Parts parts={sheet.wholeDay} mine={marked} />
        </section>
      ) : null}

      {sheet.before.length > 0 ? (
        <section aria-labelledby="before" className="mb-6">
          <h2 id="before" className="text-lg text-charcoal">
            Before the day
          </h2>
          <ul className="divide-y divide-charcoal/10">
            {sheet.before.map((job) => (
              <li key={job.label} className="flex justify-between gap-4 py-2">
                <span className="text-charcoal">{job.label}</span>
                {job.by ? <span className="shrink-0 text-sm text-slate">by {job.by}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {charis ? <SheetCharis key={publishedAt} sheet={sheet} token={token} publishedAt={publishedAt} /> : null}

      <section aria-labelledby="confirm" className="rounded border border-charcoal/10 bg-stone/60 px-4 py-4">
        <h2 id="confirm" className="text-lg text-charcoal">
          Is this right?
        </h2>
        <div aria-live="polite">
          {confirmedCurrent ? (
            <p className="text-sm text-slate">
              You confirmed this on {confirmedOn}. Thank you.
            </p>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate">
                {confirmedOn !== null ? `This has changed since you confirmed it on ${confirmedOn}. ` : ""}
                Confirming tells whoever sent this link that you have it, and when.
              </p>
              <Button icon={Check} tone="primary" disabled={confirming} onClick={() => void confirm()}>
                Confirm
              </Button>
              {notConfirmed ? (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {notConfirmed}
                </p>
              ) : null}
            </>
          )}
        </div>
      </section>

      {onBusiness ? null : <StayConnected token={token} />}

      <footer className="mt-12 text-center text-xs text-slate">
        This page holds what you have been sent for this wedding, and not the guest list. It was updated{" "}
        {dayOf(publishedAt)}, and updates itself when it changes.
      </footer>
      {onBusiness ? null : (
        <>
          <p className="mt-3 text-center text-xs text-slate">
            Are you a supplier?{" "}
            <Link href="/supplier/card" className="underline">
              Make your own card
            </Link>
          </p>
          <p className="mt-2 text-center text-xs text-slate">
            Are you the venue?{" "}
            <Link href="/venues" className="underline">
              Make your venue page
            </Link>
          </p>
        </>
      )}
    </Frame>
  );
}

/** One sitting's diets and room, where the couple ticked them. */
function SittingView({ id, name, diets, room }: { id: string; name?: string } & Pick<CallSheet, "diets" | "room">) {
  const at = name ? ` at ${name}` : "";
  return (
    <>
      {diets ? (
        <section aria-labelledby={id} className="mb-6">
          <h2 id={id} className="text-lg text-charcoal">
            Diets by table{at}
          </h2>
          <p className="text-sm text-slate">
            {diets.length === 0 ? "None recorded." : "A guest with two needs is counted under both. Check allergies with whoever sent this."}
          </p>
          <ul className="divide-y divide-charcoal/10">
            {diets.map(({ table, counts }, index) => (
              <li key={index} className="flex justify-between gap-4 py-2">
                <span className="text-charcoal">{table}</span>
                <span className="text-right text-charcoal">{counts.map(({ diet, count }) => `${count} ${diet}`).join(", ")}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {room ? (
        <div className="mb-6">
          {name ? <h2 className="text-lg text-charcoal">Room for {name}</h2> : null}
          <GuestRoom snapshot={room} highlight={null} label={`The room plan${at}`} zoomLabel="Zoom in" />
        </div>
      ) : null}
    </>
  );
}
