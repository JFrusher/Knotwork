"use client";

import { PlannedBy } from "@/components/brand/PlannedBy";
import { useEffect, useState } from "react";
import { localDay, longDate } from "@/lib/dates";
import { GuestRoom } from "@/components/share/GuestRoom";
import { keepForOffline } from "@/lib/offline";
import { isWebAddress, SLOT_LABELS } from "@/lib/model/jobLinks";
import { importShareKey, unseal } from "@/lib/share/crypto";
import { keptHelperSheetSchema } from "@/lib/helpers/schemas";
import type { z } from "zod";
import type { SealedSheet } from "@/lib/helpers/store";
import { reportError, reportProblem } from "@/lib/sentry/report";

/** Where this phone keeps the sheet it last opened, for when there is no signal. */
const keptKey = (token: string) => `knotwork.helper.${token}`;

type Kept = z.infer<typeof keptHelperSheetSchema>;

function readKept(token: string): Kept | null {
  const stored = localStorage.getItem(keptKey(token));
  return stored === null ? null : keptHelperSheetSchema.parse(JSON.parse(stored));
}

const couldNotOpen = "This link could not be opened. Copy the whole link and try again.";

/** The plan and the ticks move on the day: look again this often while the page is on screen. */
const REFRESH_MS = 60_000;

function keep(token: string, kept: Kept | null): void {
  try {
    if (kept) localStorage.setItem(keptKey(token), JSON.stringify(kept));
    else localStorage.removeItem(keptKey(token));
  } catch {
    // Private browsing, or storage full: it still opens while there is signal.
  }
}

/**
 * The page a day-of helper's link opens: the run of the day, their jobs and
 * their team's, the boxes, the photos, and the crew's numbers.
 *
 * As the suppliers' page: the key is in the URL fragment, which the browser
 * never sends, so the host holding the sheet cannot read it. Once opened it is
 * kept on the phone, so it opens with no signal at the venue. A link taken
 * down or run out removes that copy the next time it is opened with signal.
 */
export function HelperPage({ token }: { token: string }) {
  const [kept, setKept] = useState<Kept | null>(null);
  const [offline, setOffline] = useState(false);
  /** The server answered, badly: the copy shows, but this phone is not offline. */
  const [stale, setStale] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [ticks, setTicks] = useState<ReadonlySet<string>>(new Set());
  const [tickProblem, setTickProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let first = true;
    // Read before anything else touches the URL. `location.hash` is the only
    // place this key ever exists.
    const key = new URLSearchParams(window.location.hash.slice(1)).get("k");
    if (!key) {
      setProblem("This link is missing the part after the # that unlocks it. Copy the whole link.");
      return;
    }

    // No answer: the copy from the last time it opened, if there is one.
    const showKept = (none: string, signal: boolean) => {
      if (!live) return;
      try {
        const held = readKept(token);
        if (held) {
          setKept(held);
          setOffline(!signal);
          setStale(signal);
        } else setProblem(none);
      } catch {
        setProblem(couldNotOpen);
      }
    };

    const open = async () => {
      let response: Response;
      try {
        response = await fetch(`/api/helpers/${token}`);
      } catch {
        showKept("There is no signal, and this link has not been opened on this phone before.", false);
        return;
      }
      // Busy or broken is not taken down: only "not found" drops the copy.
      if (response.status === 429 || response.status >= 500) {
        reportProblem(`helper link could not be read: ${response.status}`);
        showKept("This link could not be opened just now. Try again in a moment.", true);
        return;
      }
      try {
        if (!response.ok) {
          reportProblem(`helper link not live: ${response.status}`);
          keep(token, null);
          if (live) setProblem("This link is not live. Ask whoever sent it for a new one.");
          return;
        }
        const sealed = (await response.json()) as SealedSheet & { ticks: string[] };
        const opened = keptHelperSheetSchema.parse({ sheet: await unseal(await importShareKey(key), sealed), publishedAt: sealed.publishedAt });
        keep(token, opened);
        if (!live) return;
        setKept(opened);
        setProblem(null);
        setOffline(false);
        setStale(false);
        setTicks(new Set(sealed.ticks));
        if (first) void keepForOffline("/helper/");
        first = false;
      } catch (cause) {
        reportError(cause, "opening a helper link");
        if (live) setProblem(couldNotOpen);
      }
    };

    void open();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void open();
    }, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [token]);

  const tick = async (id: string, done: boolean) => {
    const flip = (on: boolean) =>
      setTicks((was) => {
        const next = new Set(was);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      });
    flip(done);
    try {
      const response = await fetch(`/api/helpers/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ item: id, done }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setTicks(new Set(((await response.json()) as { ticks: string[] }).ticks));
      setTickProblem(null);
    } catch {
      flip(!done);
      setTickProblem("That tick did not save. It needs signal, so try again in a moment.");
    }
  };

  /** A tick box for a job or shot, when its sheet was published with ids. */
  const box = (id: string, label: string) =>
    id ? (
      <input
        type="checkbox"
        aria-label={`${label}: done`}
        checked={ticks.has(id)}
        disabled={offline}
        onChange={(event) => void tick(id, event.target.checked)}
        className="mt-1 size-5 shrink-0 accent-charcoal"
      />
    ) : null;

  if (problem) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="mb-3 text-2xl">Not this link</h1>
        <p className="text-slate">{problem}</p>
      </main>
    );
  }

  if (!kept) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-slate">Opening…</p>
      </main>
    );
  }

  const { sheet, publishedAt } = kept;
  const shots = sheet.shots.filter((section) => section.shots.length > 0);

  return (
    <main className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
      {sheet.plannedBy ? <PlannedBy brand={sheet.plannedBy} /> : null}
      <header className="mb-8">
        <p className="text-sm text-slate">For {[sheet.helper.name, sheet.helper.team].filter(Boolean).join(", ")}</p>
        <h1 className="font-display text-3xl text-charcoal sm:text-4xl">{sheet.wedding.names || "The wedding"}</h1>
        <p className="mt-1 text-slate">
          {[sheet.wedding.venue, sheet.wedding.date ? longDate(sheet.wedding.date) : ""].filter(Boolean).join(" · ")}
        </p>
        {offline || stale ? (
          <p role="status" className="mt-3 rounded border border-charcoal/10 bg-stone/60 px-3 py-2 text-sm text-charcoal">
            {offline ? "No signal." : "This could not be refreshed just now."} This is the copy on your phone from {longDate(localDay(new Date(publishedAt)))}.
          </p>
        ) : null}
        {tickProblem ? (
          <p role="alert" className="mt-3 rounded border border-warn/40 bg-stone/60 px-3 py-2 text-sm text-charcoal">
            {tickProblem}
          </p>
        ) : null}
      </header>

      <section aria-labelledby="jobs" className="mb-8">
        <h2 id="jobs" className="text-lg text-charcoal">
          Your jobs
        </h2>
        {sheet.jobs.length === 0 ? (
          <p className="text-sm text-slate">Nothing on the running order for you yet.</p>
        ) : (
          <ol className="divide-y divide-charcoal/10">
            {sheet.jobs.map((job) => (
              <li key={job.id || `${job.when}-${job.label}`} className="flex gap-4 py-2">
                {box(job.id, job.label)}
                <span className="w-28 shrink-0 text-charcoal tabular-nums">{job.when}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-charcoal ${ticks.has(job.id) ? "line-through" : ""}`}>{job.label}</span>
                  <span className="block text-sm text-slate">{[job.where, job.who.join(", ")].filter(Boolean).join(" · ")}</span>
                  {job.links ? <Linked job={job.label} links={job.links} room={sheet.room} /> : null}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="day" className="mb-8">
        <h2 id="day" className="text-lg text-charcoal">
          The day
        </h2>
        <ol className="divide-y divide-charcoal/10">
          {sheet.day.map((block) => (
            <li key={`${block.when}-${block.label}`} className="flex gap-4 py-2">
              <span className="w-28 shrink-0 text-charcoal tabular-nums">{block.when}</span>
              <span>
                <span className="block text-charcoal">{block.label}</span>
                {block.where ? <span className="block text-sm text-slate">{block.where}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {sheet.boxes.length > 0 ? (
        <section aria-labelledby="boxes" className="mb-8">
          <h2 id="boxes" className="text-lg text-charcoal">
            The boxes
          </h2>
          <ul className="divide-y divide-charcoal/10">
            {sheet.boxes.map((box) => (
              <li key={box.number} className="py-2">
                <span className="block text-charcoal">
                  {box.number}. {box.name}
                </span>
                <span className="block text-sm text-slate">{[box.where, box.takenBy.join(", ")].filter(Boolean).join(" · ")}</span>
                {box.items.length > 0 ? <span className="block text-sm text-charcoal">{box.items.join(", ")}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {shots.length > 0 ? (
        <section aria-labelledby="shots" className="mb-8">
          <h2 id="shots" className="text-lg text-charcoal">
            The photos
          </h2>
          {shots.map((section) => (
            <div key={section.section} className="mb-3">
              <h3 className="text-sm text-slate">{section.section}</h3>
              <ol className="divide-y divide-charcoal/10">
                {section.shots.map((shot, index) => (
                  <li key={`${index}-${shot.label}`} className="flex gap-4 py-2">
                    {box(shot.id, shot.label)}
                    <span>
                      <span className={`block text-charcoal ${ticks.has(shot.id) ? "line-through" : ""}`}>{shot.label}</span>
                      <span className="block text-sm text-slate">{shot.names.join(", ")}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </section>
      ) : null}

      {sheet.crew.length > 0 ? (
        <section aria-labelledby="ring" className="mb-8">
          <h2 id="ring" className="text-lg text-charcoal">
            Numbers to ring
          </h2>
          <ul className="divide-y divide-charcoal/10">
            {sheet.crew.map((contact) => (
              <li key={contact.phone} className="flex justify-between gap-4 py-2">
                <span>
                  <span className="block text-charcoal">{contact.name}</span>
                  <span className="block text-sm text-slate">{contact.role}</span>
                </span>
                <a
                  href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                  aria-label={`Ring ${contact.name}, ${contact.phone}`}
                  className="shrink-0 text-charcoal underline underline-offset-4 tabular-nums"
                >
                  {contact.phone}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="mt-12 text-center text-xs text-slate">
        This page holds the day, your jobs and the crew&rsquo;s numbers, and nothing about the guests beyond names in the
        photos and on your jobs. It was updated {longDate(localDay(new Date(publishedAt)))}, and{" "}
        {sheet.wedding.date ? "stops working the day after the wedding." : "works until whoever sent it takes it down."}
      </footer>
    </main>
  );
}

/** What a job is done with and where, and the room with its tables and chairs marked. */
function Linked({ job, links, room }: { job: string; links: NonNullable<Kept["sheet"]["jobs"][number]["links"]>; room: Kept["sheet"]["room"] }) {
  /** Which spot the room is open on, or null while it is shut. */
  const [shown, setShown] = useState<number | null>(null);
  // One button a spot; an area alone gets one that shows the whole room.
  const places = links.spots.length > 0 ? links.spots : links.area ? [null] : [];
  const open = shown === null ? null : (places[shown] ?? null);
  return (
    <span className="mt-2 block rounded bg-stone px-3 py-2 text-sm text-charcoal">
      {links.things.map((thing, index) => (
        <span key={`${index}-${thing.label}`} className="block break-words">
          <span className="text-slate">{SLOT_LABELS[thing.slot]}</span>{" "}
          {isWebAddress(thing.label) ? (
            <a href={thing.label} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
              {thing.label}
            </a>
          ) : (
            thing.label
          )}
          {thing.detail ? <span className="block text-slate">{thing.detail}</span> : null}
        </span>
      ))}
      {room
        ? places.map((spot, index) => (
            <button
              key={index}
              type="button"
              aria-expanded={shown === index}
              onClick={() => setShown(shown === index ? null : index)}
              className="mt-2 min-h-11 w-full rounded border border-charcoal/30 bg-parchment text-charcoal"
            >
              {shown === index ? "Hide the room" : places.length === 1 || !spot ? "Show me where" : `Show me ${spot.table}${spot.seat ? `, seat ${spot.seat}` : ""}`}
            </button>
          ))
        : null}
      {room && shown !== null ? (
        <span className="-mt-8 block">
          <GuestRoom
            key={shown}
            snapshot={room}
            highlight={open ? { name: "", ...open } : null}
            heading="h3"
            label={`The room for “${job}”`}
            zoomLabel="Zoom in"
          />
        </span>
      ) : null}
    </span>
  );
}
