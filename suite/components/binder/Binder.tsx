"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Phone } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { arrivals, arrivedKey, contacts, dayClock, findBoxes, findGuests, laidKey, nowAndNext, runLate, walkingOrder, runningOrder, takenKey, type BinderBlock } from "@/lib/binder/binder";
import { coming, resolveMembers } from "@/lib/cast/resolve";
import { readCast, readGuests, readSeating, readShots } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { placesAt, setupsInUse } from "@/lib/tables/sheet";
import { SetupPicture } from "@/components/tables/SetupPicture";
import { venueSheet } from "@/components/tables/venueSheet";
import { useWriters } from "@/lib/model/useSuite";
import { formatClock } from "@/lib/minutes";
import { clockTime, longDate } from "@/lib/dates";
import { useWords } from "@/lib/words/useWords";
import { EYEBROW } from "@/components/ui/eyebrow";
import { keepForOffline } from "@/lib/offline";

type Part = "now" | "day" | "ring" | "find" | "shots" | "tables";
const PARTS: Array<{ id: Part; name: string }> = [
  { id: "now", name: "Now" },
  { id: "day", name: "Day" },
  { id: "ring", name: "Ring" },
  { id: "find", name: "Find" },
  { id: "shots", name: "Shots" },
  { id: "tables", name: "Tables" },
];

/** A time as the day's own clock gives it: `13:45`, `00:40 +1`. */
const at = (minute: number) => formatClock(minute);

/**
 * The wedding on the day, on a phone: what is on now and next, the running
 * order, who to ring, where a guest sits, the shots to tick off, and how each table should be laid.
 *
 * The one change it makes to the wedding is running late. Shots and arrivals
 * ticked off are kept on this phone only — two people with the list open should
 * not be able to disagree about the wedding by doing it. And it works without signal, from the copy last
 * saved to this phone: see `binder-sw.js`.
 */
export function Binder() {
  const status = useKnotworkStore((s) => s.status);
  const doc = useKnotworkStore((s) => s.doc);
  const words = useWords();
  const savedAt = useKnotworkStore((s) => s.savedAt);
  const [part, setPart] = useState<Part>("now");
  const [now, setNow] = useState(() => Date.now());
  const [online, setOnline] = useState(true);

  // The clock moves on its own; a minute's resolution is all a day needs.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      clearInterval(tick);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    void keepForOffline("/binder");
  }, []);

  const blocks = useMemo(() => runningOrder(doc), [doc]);
  const clock = dayClock(doc, blocks, now);

  const laid = useMemo(() => (hiddenToolIds(doc).has("tables") ? [] : setupsInUse(venueSheet(doc))), [doc]);
  // Six fit a small phone; a wedding that has not laid any tables keeps its five.
  const parts = PARTS.filter((entry) => entry.id !== "tables" || laid.length > 0);

  if (status !== "ready") return <p className="p-6 text-slate">Opening the wedding…</p>;

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-parchment">
      <header className="border-b border-charcoal/10 px-4 pt-4 pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-2xl text-charcoal">{doc.event.coupleNames || "The wedding"}</h1>
          <Link href="/" className="text-sm text-slate underline">
            Planner
          </Link>
        </div>
        <p className="text-sm text-slate">
          {[doc.event.venueName, doc.event.date ? longDate(doc.event.date, words) : ""].filter(Boolean).join(" · ")}
        </p>
        <p role="status" className="mt-1 text-xs text-slate">
          {online ? "Kept up to date while there is signal." : "No signal — this is the copy on this phone."}
          {savedAt ? ` Saved at ${clockTime(savedAt, words)}.` : ""}
        </p>
      </header>

      <nav aria-label="The Binder" className="sticky top-0 z-10 grid auto-cols-fr grid-flow-col border-b border-charcoal/10 bg-parchment">
        {parts.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={part === entry.id}
            onClick={() => setPart(entry.id)}
            className={`min-h-12 text-sm ${part === entry.id ? "border-b-2 border-gold text-charcoal" : "text-slate"}`}
          >
            {entry.name}
          </button>
        ))}
      </nav>

      <main className="flex-1 px-4 py-4 pb-40">
        {part === "now" ? <Now blocks={blocks} clock={clock} /> : null}
        {part === "day" ? <Day blocks={blocks} minute={clock.phase === "on" ? clock.minute : null} /> : null}
        {part === "ring" ? <Ring /> : null}
        {part === "find" ? <Find /> : null}
        {part === "shots" ? <Shots /> : null}
        {part === "tables" ? <Tables laid={laid} /> : null}
      </main>
    </div>
  );
}

function Now({ blocks, clock }: { blocks: BinderBlock[]; clock: ReturnType<typeof dayClock> }) {
  if (blocks.length === 0) return (
      <p className="text-slate">
        There is no running order yet. It is made in{" "}
        <Link href="/timeline" className="underline">
          Timeline
        </Link>
        .
      </p>
    );
  if (clock.phase === "after") return <p className="text-lg text-charcoal">The day is over. Congratulations.</p>;
  if (clock.phase === "before") {
    return (
      <section aria-label="Now">
        <p className="text-lg text-charcoal">
          {clock.daysAway <= 1 ? "Tomorrow." : `In ${clock.daysAway} days.`} The day starts at {at(blocks[0]!.startMin)}.
        </p>
        <BlockList title="First" blocks={blocks.slice(0, 3)} />
      </section>
    );
  }
  const { now, next } = nowAndNext(blocks, clock.minute);
  return (
    <section aria-label="Now">
      <p className="text-sm text-slate">{at(clock.minute)} at the venue</p>
      {now.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {now.map((block) => (
            <li key={block.id} className="rounded-lg border-2 border-gold/60 px-4 py-3">
              <span className="block text-xl text-charcoal">{block.label}</span>
              <span className="block text-sm text-slate">
                {[block.location, `until ${at(block.endMin)}`, block.lane].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-lg text-charcoal">Nothing on this minute.</p>
      )}
      <BlockList title="Next" blocks={next} />
      {next.length > 0 ? <RunningLate minute={clock.minute} /> : null}
      <Arrivals minute={clock.minute} />
    </section>
  );
}

/** Puts back everything still to start, for the whole wedding: every list and link reads the running order. */
function RunningLate({ minute }: { minute: number }) {
  const { setTimeline } = useWriters();
  // Kept on the phone, so a wrong tap can still be taken back after a reload.
  const key = `${arrivedKey(useKnotworkStore((s) => s.weddingId))}.moved`;
  const [moved, setMoved] = useState(0);
  useEffect(() => setMoved(Number(localStorage.getItem(key))), [key]);
  const move = (delta: number) => {
    setTimeline(runLate(useKnotworkStore.getState().doc, minute, delta), { label: "running late" });
    setMoved(moved + delta);
    localStorage.setItem(key, String(moved + delta));
  };
  return (
    <div className="mt-6">
      <button type="button" onClick={() => move(10)} className="min-h-12 w-full rounded-lg border border-gold bg-gold/10 px-4 text-charcoal">
        Running late: move the rest 10 minutes
      </button>
      {moved > 0 ? (
        <p className="mt-2 flex items-center justify-between gap-3 text-sm text-charcoal">
          <span role="status">Moved {moved} minutes later.</span>
          <button type="button" onClick={() => move(-10)} className="min-h-11 px-2 underline">
            Take 10 back
          </button>
        </p>
      ) : null}
    </div>
  );
}

function Arrivals({ minute }: { minute: number }) {
  const doc = useKnotworkStore((s) => s.doc);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [here, toggle] = useTicks(arrivedKey(weddingId));
  const due = useMemo(() => arrivals(doc), [doc]);
  if (due.length === 0) return null;
  return (
    <>
      <h2 className={`mt-6 text-slate ${EYEBROW}`}>Arrivals</h2>
      <ul aria-label="Arrivals" className="mt-1 divide-y divide-charcoal/10">
        {due.map((supplier) => {
          const late = !here.has(supplier.tag) && minute >= supplier.atMin;
          return (
            <li key={supplier.tag} className="flex items-center gap-3 py-2">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" checked={here.has(supplier.tag)} onChange={() => toggle(supplier.tag)} className="size-5" />
                <span>
                  <span className="block text-charcoal">{supplier.name}</span>
                  <span className={`block text-xs ${late ? "font-medium text-danger" : "text-slate"}`}>
                    {at(supplier.atMin)}
                    {late ? " · not here yet" : ""}
                  </span>
                </span>
              </label>
              {late && supplier.phone ? (
                <a href={`tel:${supplier.phone.replace(/[^\d+]/g, "")}`} aria-label={`Ring ${supplier.name}`} className="flex min-h-11 items-center gap-2 rounded border border-charcoal/15 px-3 text-charcoal">
                  <Phone size={16} aria-hidden />
                  Ring
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-xs text-slate">Ticks stay on this phone.</p>
    </>
  );
}

/** What has been ticked off on this phone, and how to tick or untick one. */
function useTicks(key: string): [ReadonlySet<string>, (id: string) => void] {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    try {
      setTicked(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]));
    } catch {
      setTicked(new Set());
    }
  }, [key]);

  const toggle = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTicked(next);
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
    } catch {
      // Private browsing, or storage full: the ticks last while the page is open.
    }
  };

  return [ticked, toggle];
}

function BlockList({ title, blocks }: { title: string; blocks: BinderBlock[] }) {
  if (blocks.length === 0) return null;
  return (
    <>
      <h2 className={`mt-6 text-slate ${EYEBROW}`}>{title}</h2>
      <ul className="mt-2 divide-y divide-charcoal/10">
        {blocks.map((block) => (
          <li key={block.id} className="flex gap-3 py-2">
            <span className="w-16 shrink-0 text-charcoal tabular-nums">{at(block.startMin)}</span>
            <span>
              <span className="block text-charcoal">{block.label}</span>
              <span className="block text-xs text-slate">{[block.location, block.lane].filter(Boolean).join(" · ")}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Day({ blocks, minute }: { blocks: BinderBlock[]; minute: number | null }) {
  const doc = useKnotworkStore((s) => s.doc);
  const walk = useMemo(() => walkingOrder(doc), [doc]);
  return (
    <section aria-label="The day">
      <ol className="divide-y divide-charcoal/10">
        {blocks.map((block) => {
          const past = minute !== null && block.endMin <= minute;
          const current = minute !== null && block.startMin <= minute && minute < block.endMin;
          return (
            // A past block is dimmed by colour, not opacity: faded slate on
            // parchment drops below the contrast a phone in daylight needs.
            <li key={block.id} aria-current={current ? "time" : undefined} className={`flex gap-3 py-2 ${current ? "bg-gold/10" : ""}`}>
              <span className={`w-16 shrink-0 tabular-nums ${past ? "text-slate" : "text-charcoal"}`}>{at(block.startMin)}</span>
              <span>
                <span className={`block ${past ? "text-slate" : "text-charcoal"}`}>{block.label}</span>
                <span className="block text-xs text-slate">{[block.location, block.lane].filter(Boolean).join(" · ")}</span>
                {walk && walk.blockId === block.id ? <WalkingOrder groups={walk.groups} /> : null}
              </span>
            </li>
          );
        })}
      </ol>
      {walk && walk.blockId === null ? (
        // The ceremony is on no part of the day yet, so the walking order has no block to sit under.
        <div className="mt-4 border-t border-charcoal/10 pt-3">
          <h2 className={`text-slate ${EYEBROW}`}>The walking order</h2>
          <WalkingOrder groups={walk.groups} />
        </div>
      ) : null}
    </section>
  );
}

/** Who walks, in order, and to what: for whoever is lining them up. */
function WalkingOrder({ groups }: { groups: NonNullable<ReturnType<typeof walkingOrder>>["groups"] }) {
  return (
    <ol aria-label="The walking order" className="mt-2 flex flex-col gap-2 border-l-2 border-gold/40 pl-3">
      {groups.map((group) => {
        const names = group.names.join(", ");
        return (
          <li key={group.id}>
            <span className="block text-charcoal">{group.label}</span>
            {names && names !== group.label ? <span className="block text-sm text-slate">{names}</span> : null}
            <span className="block text-xs text-slate">{[group.cue, group.song && `♪ ${group.song}`].filter(Boolean).join(" · ")}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Ring() {
  const doc = useKnotworkStore((s) => s.doc);
  const people = useMemo(() => contacts(doc), [doc]);
  if (people.length === 0) return <p className="text-slate">No numbers yet. Suppliers’ numbers are kept in Timeline and Delegation.</p>;
  return (
    <section aria-label="Who to ring">
      <ul className="divide-y divide-charcoal/10">
        {people.map((contact) => (
          <li key={contact.phone} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-charcoal">{contact.name}</span>
              <span className="block text-xs text-slate capitalize">{contact.role}</span>
            </span>
            <a
              href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
              aria-label={`Ring ${contact.name}, ${contact.phone}`}
              className="flex min-h-11 items-center gap-2 rounded border border-charcoal/15 px-3 text-charcoal"
            >
              <Phone size={16} aria-hidden />
              {contact.phone}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Find() {
  const doc = useKnotworkStore((s) => s.doc);
  const [query, setQuery] = useState("");
  const found = useMemo(() => findGuests(doc, query), [doc, query]);
  const boxes = useMemo(() => findBoxes(doc, query), [doc, query]);
  return (
    <section aria-label="Find">
      <input
        type="search"
        aria-label="A guest, a box, or what is in one"
        placeholder="A guest, a box, or what is in one"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full rounded border border-charcoal/15 bg-parchment px-3 py-3 text-base text-charcoal focus:border-gold"
      />
      {query.trim() && found.length === 0 && boxes.length === 0 ? <p className="mt-3 text-slate">Nothing here is called that.</p> : null}
      {found.length > 0 ? (
        <ul aria-label="Guests" className="mt-3 divide-y divide-charcoal/10">
          {found.map((guest) => (
            <li key={guest.id} className="flex justify-between gap-3 py-3">
              <span className="text-charcoal">{guest.name}</span>
              <span className="text-charcoal">{guest.table}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {boxes.length > 0 ? (
        <ul aria-label="Boxes" className="mt-3 divide-y divide-charcoal/10">
          {boxes.map((found) => (
            <li key={found.key} className="py-3">
              <span className="block text-charcoal">{found.item ?? found.box}</span>
              <span className="block text-sm text-slate">
                {found.item ? `In ${found.box}. ` : ""}
                {found.where}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function Shots() {
  const doc = useKnotworkStore((s) => s.doc);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [taken, toggle] = useTicks(takenKey(weddingId));

  const sections = useMemo(() => {
    const shots = readShots(doc);
    const cast = readCast(doc);
    const guests = readGuests(doc);
    const seating = readSeating(doc);
    return shots.sections.map((section) => ({
      id: section.id,
      name: section.name,
      shots: section.shots.map((shot) => ({
        id: shot.id,
        ...resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, doc.event),
        people: coming(resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, doc.event).people),
      })),
    }));
  }, [doc]);

  const all = sections.flatMap((section) => section.shots);
  if (all.length === 0) return <p className="text-slate">No shot list yet. It is made in Group shots.</p>;

  return (
    <section aria-label="The shot list">
      <p className="text-sm text-slate">
        {all.filter((shot) => taken.has(shot.id)).length} of {all.length} taken. Ticks stay on this phone.
      </p>
      {sections.map((section) => (
        <div key={section.id} className="mt-4">
          <h2 className={`text-slate ${EYEBROW}`}>{section.name}</h2>
          <ul className="mt-1 divide-y divide-charcoal/10">
            {section.shots.map((shot) => (
              <li key={shot.id}>
                <label className="flex min-h-12 items-start gap-3 py-2">
                  <input type="checkbox" checked={taken.has(shot.id)} onChange={() => toggle(shot.id)} className="mt-1 size-5" />
                  <span className={taken.has(shot.id) ? "text-slate line-through" : "text-charcoal"}>
                    <span className="block">{shot.label}</span>
                    <span className="block text-xs text-slate">{shot.people.map((person) => person.name).join(", ")}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** How each table should be laid, for whoever walks the room before the doors open. */
function Tables({ laid }: { laid: ReturnType<typeof setupsInUse> }) {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [checked, toggle] = useTicks(laidKey(weddingId));
  const all = laid.flatMap(({ tables }) => tables);
  return (
    <section aria-label="The tables">
      <p className="text-sm text-slate">
        {all.filter((table) => checked.has(table.id)).length} of {all.length} checked. Ticks stay on this phone.
      </p>
      {laid.map(({ setup, tables }) => (
        <div key={setup.id} className="mt-4">
          <h2 className={`text-slate ${EYEBROW}`}>{setup.name || "Unnamed"}</h2>
          <div className="mt-2">
            <SetupPicture setup={setup} tables={tables} />
          </div>
          <ul className="mt-2 divide-y divide-charcoal/10">
            {tables.map((table) => (
              <li key={table.id}>
                <label className="flex min-h-12 items-center gap-3 py-2">
                  <input type="checkbox" checked={checked.has(table.id)} onChange={() => toggle(table.id)} className="size-5" />
                  <span className={checked.has(table.id) ? "text-slate line-through" : "text-charcoal"}>{table.label}</span>
                  <span className="ml-auto text-xs text-slate">
                    {table.kind}, {placesAt(table)} places
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
