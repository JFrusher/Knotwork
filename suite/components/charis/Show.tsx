"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Check, Copy, Mail, MessageSquare, Phone } from "lucide-react";
import type { Knotwork } from "@jfrusher/knotwork";
import { showsIn, type Show } from "@/lib/assistant/show";
import { dayPlaces, guestName, isComing, readBoxes, readCrew, readGuests, readSeating, readTimeline } from "@/lib/model/slices";
import { neededAt, packing, whereBy } from "@/lib/boxes/view";
import { walkingOrder } from "@/lib/binder/binder";
import { dietaryLabel } from "@/lib/model/dietary";
import { money } from "@/lib/money/money";
import { formatClock } from "@/lib/minutes";
import { hhmm, longDate, todayIso } from "@/lib/dates";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { MOST_CHAIRS, TableGlyph } from "./Answer";

/**
 * What Charis shows rather than tells: a table and who sits at it, every
 * table at a glance, the money, the run of the day. Drawn here from the
 * wedding as it is, names and all; she only said which to show. Each opens
 * its page in the app.
 */
export function Shows({ text, ids, onGo }: { text: string; ids: Record<string, string>; onGo: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const shows = showsIn(text);
  return (
    <div className="mt-3 space-y-2">
      {shows.map((show, i) => (
        <motion.div
          key={`${i}${show.kind}${"label" in show ? show.label : "code" in show ? show.code : ""}`}
          initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ delay: 0.1 * i, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <Shown doc={doc} show={show} ids={ids} onGo={onGo} />
        </motion.div>
      ))}
    </div>
  );
}

function Shown({ doc, show, ids, onGo }: { doc: Knotwork; show: Show; ids: Record<string, string>; onGo: () => void }) {
  if (show.kind === "seat") return <Seat doc={doc} id={ids[show.code]} onGo={onGo} />;
  if (show.kind === "supplier") return <Supplier doc={doc} id={ids[show.code]} onGo={onGo} />;
  if (show.kind === "helper") return <Helper doc={doc} id={ids[show.code]} onGo={onGo} />;
  if (show.kind === "box") return <BoxCard doc={doc} number={show.number} onGo={onGo} />;
  if (show.kind === "diet") return <Diet doc={doc} need={show.key} onGo={onGo} />;
  if (show.kind === "ceremony") return <Ceremony doc={doc} onGo={onGo} />;
  if (show.kind === "table") return <OneTable doc={doc} label={show.label} onGo={onGo} />;
  if (show.kind === "tables") return <AllTables doc={doc} onGo={onGo} />;
  if (show.kind === "money") return <Money doc={doc} onGo={onGo} />;
  return <Day doc={doc} onGo={onGo} />;
}

/** In the Binder a card opens nothing: the day is no time to be sent off to the planner. */
export const StayHere = createContext(false);

function Go({ href, onGo, className, children }: { href: string; onGo: () => void; className: string; children: ReactNode }) {
  return useContext(StayHere) ? (
    <div className={className}>{children}</div>
  ) : (
    <Link href={href} onClick={onGo} className={className}>
      {children}
    </Link>
  );
}

function Card({ href, title, detail, onGo, children }: { href: string; title: string; detail: string; onGo: () => void; children: ReactNode }) {
  const stay = useContext(StayHere);
  return (
    <div className="rounded-[1.35rem] border border-charcoal/10 bg-white/75 p-3.5 shadow-[0_1px_2px_rgb(28_25_23/0.05)]">
      <Go href={href} onGo={onGo} className="group flex items-baseline gap-2">
        <span className="font-display text-[1.05rem] text-charcoal">{title}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-slate">{detail}</span>
        {stay ? null : <ArrowUpRight size={15} aria-label="Open" className="shrink-0 self-center text-slate/60 transition group-hover:text-gold" />}
      </Go>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

function OneTable({ doc, label, onGo }: { doc: Knotwork; label: string; onGo: () => void }) {
  const seating = readSeating(doc);
  const table = Object.values(seating.tables).find((t) => t.label.trim().toLowerCase() === label.toLowerCase());
  if (!table) return null;
  const seated = Object.values(readGuests(doc)).filter((guest) => guest.assignedTableId === table.id);
  return (
    <Card href={`/seating?select=${encodeURIComponent(table.id)}`} title={table.label} detail={`${seated.length} of ${table.capacity} seats`} onGo={onGo}>
      <div className="flex gap-3">
        <TableGlyph seated={seated.length} capacity={table.capacity} />
        <ul className="grid min-w-0 flex-1 grid-cols-1 gap-x-3 gap-y-1 text-sm text-charcoal sm:grid-cols-2">
          {seated.map((guest) => (
            <li key={guest.id} className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{guestName(guest)}</span>
              {guest.dietary ? <span className="shrink-0 rounded-full bg-stone px-1.5 text-[0.65rem] text-slate">{guest.dietary}</span> : null}
            </li>
          ))}
          {seated.length === 0 ? <li className="text-slate">Nobody yet</li> : null}
        </ul>
      </div>
    </Card>
  );
}

/** Where one guest sits: the table from above with their chair lit, and who is beside them. */
function Seat({ doc, id, onGo }: { doc: Knotwork; id: string | undefined; onGo: () => void }) {
  const guests = readGuests(doc);
  const guest = id ? guests[id] : undefined;
  if (!guest) return null;
  const table = guest.assignedTableId ? readSeating(doc).tables[guest.assignedTableId] : undefined;
  if (!table) {
    return (
      <Card href="/seating" title={guestName(guest)} detail="No table yet" onGo={onGo}>
        <p className="text-sm text-slate">Not seated yet.</p>
      </Card>
    );
  }
  const chair = table.assignedGuestIds.indexOf(guest.id);
  const beside = table.assignedGuestIds.flatMap((other) => (other && other !== guest.id && guests[other] ? [guestName(guests[other])] : []));
  return (
    <Card
      href={`/seating?select=${encodeURIComponent(table.id)}`}
      title={guestName(guest)}
      detail={`${table.label}${chair === -1 ? "" : `, chair ${chair + 1} of ${table.capacity}`}`}
      onGo={onGo}
    >
      <div className="flex items-center gap-4">
        <TableGlyph
          seated={beside.length + 1}
          capacity={table.capacity}
          lit={chair}
          filled={Array.from({ length: Math.max(0, Math.min(Math.floor(table.capacity), MOST_CHAIRS)) }, (_, i) => Boolean(table.assignedGuestIds[i]))}
          size="size-24"
        />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-display text-lg text-charcoal">{table.label}</p>
          {guest.dietary ? <p className="text-xs text-slate">{guest.dietary}</p> : null}
          <p className="mt-1 text-xs text-slate">
            {beside.length === 0 ? "Nobody else here yet" : `With ${beside.slice(0, 4).join(", ")}${beside.length > 4 ? ` and ${beside.length - 4} more` : ""}`}
          </p>
        </div>
      </div>
    </Card>
  );
}

/** One supplier, and the quickest way to reach them: ring, text, email, or copy what is shown. */
function Supplier({ doc, id, onGo }: { doc: Knotwork; id: string | undefined; onGo: () => void }) {
  const crew = readCrew(doc);
  const team = crew.teams.find((entry) => entry.id === id);
  if (!team) return null;
  const arrival = readTimeline(doc).tagDetails.find((detail) => detail.tag === team.tag)?.arrivalMin;
  const owed = money(crew).suppliers.find((entry) => entry.team.id === team.id)?.owed ?? 0;
  // "+44 (0)7700 900123" is dialled without the (0).
  const number = team.phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  const facts = [
    typeof arrival === "number" ? `Arrives ${formatClock(arrival)}` : "",
    team.confirmedOn ? "Confirmed" : "Not confirmed yet",
    owed > 0 ? `${amount(owed)} still to pay` : "",
  ].filter(Boolean);
  return (
    <Card href="/delegation" title={team.name} detail={team.tag ?? "Supplier"} onGo={onGo}>
      <p className="text-xs text-slate">{facts.join(" · ")}</p>
      {team.notes ? <p className="mt-1 line-clamp-2 text-sm text-charcoal/80">{team.notes}</p> : null}
      <dl className="mt-2 space-y-1 text-sm">
        {team.phone ? <Detail name="Phone" value={team.phone} /> : null}
        {team.email ? <Detail name="Email" value={team.email} /> : null}
      </dl>
      {number || team.email ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {number ? <Action href={`tel:${number}`} label={`Call ${team.name}`} icon={<Phone size={15} aria-hidden />} text="Call" /> : null}
          {number ? <Action href={`sms:${number}`} label={`Text ${team.name}`} icon={<MessageSquare size={15} aria-hidden />} text="Text" /> : null}
          {team.email ? <Action href={`mailto:${team.email.replace(/[?&#,;\s]/g, encodeURIComponent)}`} label={`Email ${team.name}`} icon={<Mail size={15} aria-hidden />} text="Email" /> : null}
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate">No number or email kept for them yet.</p>
      )}
    </Card>
  );
}

/** One helper's jobs on the day, in the order they come. */
function Helper({ doc, id, onGo }: { doc: Knotwork; id: string | undefined; onGo: () => void }) {
  const crew = readCrew(doc);
  // A helper who is also a guest is known by their guest id.
  const person = crew.people.find((entry) => entry.id === id || entry.guestId === id);
  if (!person) return null;
  const places = dayPlaces(doc);
  const jobs = crew.jobs
    .filter((job) => job.personIds.includes(person.id))
    .flatMap((job) => {
      const place = job.blockId === null ? undefined : places.get(job.blockId);
      return place ? [{ label: job.label, place }] : [];
    })
    .sort((a, b) => a.place.startMin - b.place.startMin);
  return (
    <Card href="/delegation" title={person.name} detail={jobs.length === 0 ? "No jobs yet" : `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}`} onGo={onGo}>
      {jobs.length === 0 ? (
        <p className="text-sm text-slate">Nothing on their list for the day.</p>
      ) : (
        <ol className="space-y-1">
          {jobs.map((job, i) => (
            <li key={`${i}${job.label}`} className="text-sm text-charcoal">
              <span className="mr-2 text-xs text-slate tabular-nums">{hhmm(job.place.startMin)}</span>
              {job.label}
              <span className="text-xs text-slate"> · {job.place.label}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** One box: where it must be by, who brings it, and what is in it. */
function BoxCard({ doc, number, onGo }: { doc: Knotwork; number: number; onGo: () => void }) {
  const box = readBoxes(doc).boxes.find((entry) => entry.number === number);
  if (!box) return null;
  const { place, lost } = neededAt(box, dayPlaces(doc));
  const { people } = readCrew(doc);
  const bringers = box.personIds.flatMap((pid) => people.find((person) => person.id === pid)?.name ?? []);
  const { packed, total } = packing(box);
  return (
    <Card href="/boxes" title={box.name || `Box ${box.number}`} detail={whereBy(place, lost)} onGo={onGo}>
      <p className="text-xs text-slate">
        {bringers.length === 0 ? "Nobody bringing it yet" : `Brought by ${bringers.join(", ")}`} · {packed} of {total} packed
      </p>
      <ul className="mt-2 space-y-0.5 text-sm text-charcoal">
        {box.items.map((item) => (
          <li key={item.id} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-3.5 shrink-0 rounded-full border ${item.packed ? "border-charcoal bg-charcoal" : "border-charcoal/30"}`} />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <span className="sr-only">{item.packed ? "packed" : "not packed"}</span>
          </li>
        ))}
        {box.items.length === 0 ? <li className="text-slate">Nothing in it yet</li> : null}
      </ul>
    </Card>
  );
}

/** Who has one dietary need, with their table, in the order the tables are read out. */
function Diet({ doc, need, onGo }: { doc: Knotwork; need: string; onGo: () => void }) {
  const tables = readSeating(doc).tables;
  const guests = Object.values(readGuests(doc))
    .filter((guest) => isComing(guest) && guest.dietary === need)
    .map((guest) => ({ guest, table: guest.assignedTableId ? (tables[guest.assignedTableId]?.label ?? "") : "" }))
    .sort((a, b) => (a.table || "~").localeCompare(b.table || "~", "en", { numeric: true }) || guestName(a.guest).localeCompare(guestName(b.guest), "en"));
  if (guests.length === 0) return null;
  return (
    <Card href="/guests" title={dietaryLabel(need)} detail={`${guests.length} ${guests.length === 1 ? "guest" : "guests"}`} onGo={onGo}>
      <ul className="space-y-1 text-sm text-charcoal">
        {guests.map(({ guest, table }) => (
          <li key={guest.id} className="flex items-baseline gap-2">
            {/* The category only: what a guest wrote about themselves can be medical, and the Binder is read in public. */}
            <span className="min-w-0 flex-1 truncate">{guestName(guest)}</span>
            <span className="shrink-0 text-xs text-slate">{table || "No table yet"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Who walks, in order, with their music, as Ceremony plans it. */
function Ceremony({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const walk = walkingOrder(doc);
  if (!walk) return null;
  return (
    <Card href="/ceremony" title="The walk" detail={`${walk.groups.length} ${walk.groups.length === 1 ? "group" : "groups"} in order`} onGo={onGo}>
      <ol className="space-y-1.5">
        {walk.groups.map((group, i) => (
          <li key={group.id} className="flex gap-2 text-sm text-charcoal">
            <span className="w-4 shrink-0 text-xs text-slate tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{group.label}</span>
              {group.names.length > 0 ? <span className="text-slate"> · {group.names.join(", ")}</span> : null}
              {group.cue || group.song ? <span className="block text-xs text-slate">{[group.cue, group.song].filter(Boolean).join(" · ")}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Action({ href, label, icon, text }: { href: string; label: string; icon: ReactNode; text: string }) {
  return (
    <a href={href} aria-label={label} className="flex min-h-11 items-center gap-1.5 rounded-full border border-charcoal/15 bg-parchment px-4 text-sm text-charcoal transition hover:border-gold">
      {icon}
      {text}
    </a>
  );
}

function Detail({ name, value }: { name: string; value: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  // No clipboard (an insecure page, some in-app browsers) throws here, and says so.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="flex items-center gap-2">
      <dt className="w-12 shrink-0 text-xs text-slate">{name}</dt>
      <dd className="min-w-0 flex-1 truncate text-charcoal">{value}</dd>
      <span role="status" className="text-xs text-slate">
        {state === "copied" ? "Copied" : state === "failed" ? "Couldn’t copy" : ""}
      </span>
      <button type="button" onClick={copy} aria-label={`Copy ${name.toLowerCase()}`} className="flex min-h-11 min-w-11 items-center justify-center text-slate">
        {state === "copied" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      </button>
    </div>
  );
}

function AllTables({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const tables = Object.values(readSeating(doc).tables);
  const guests = Object.values(readGuests(doc));
  const at = (id: string) => guests.filter((guest) => guest.assignedTableId === id).length;
  const seats = tables.reduce((sum, t) => sum + t.capacity, 0);
  const taken = tables.reduce((sum, t) => sum + at(t.id), 0);
  return (
    <Card href="/seating" title="Your tables" detail={`${taken} of ${seats} seats taken`} onGo={onGo}>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {tables.map((table) => {
          const seated = at(table.id);
          const over = seated > table.capacity;
          return (
            <Go
              key={table.id}
              href={`/seating?select=${encodeURIComponent(table.id)}`}
              onGo={onGo}
              className={`rounded-xl border px-2 py-1.5 transition hover:border-gold ${over ? "border-warn/40 bg-warn-soft/60" : "border-charcoal/5 bg-stone/50"}`}
            >
              <div className="truncate text-xs text-charcoal">{table.label}</div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-charcoal/10">
                <div
                  className={`h-full rounded-full ${over ? "bg-warn" : seated === table.capacity ? "bg-charcoal" : "bg-gold"}`}
                  style={{ width: `${Math.min(100, (seated / Math.max(1, table.capacity)) * 100)}%` }}
                />
              </div>
              <div className="mt-0.5 text-[0.65rem] text-slate tabular-nums">
                {seated}/{table.capacity}
              </div>
            </Go>
          );
        })}
      </div>
    </Card>
  );
}

const amount = (n: number) => n.toLocaleString();

function Money({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const accounts = useMemo(() => money(readCrew(doc)), [doc]);
  const whole = Math.max(accounts.budget ?? 0, accounts.committed, 1);
  const pct = (n: number) => `${Math.min(100, (n / whole) * 100)}%`;
  return (
    <Card
      href="/money"
      title="Your money"
      detail={accounts.budget === null ? `${amount(accounts.committed)} committed` : `${amount(accounts.left ?? 0)} left of ${amount(accounts.budget)}`}
      onGo={onGo}
    >
      <div className="relative h-2.5 overflow-hidden rounded-full bg-charcoal/10" aria-hidden>
        <div className="absolute inset-y-0 left-0 rounded-full bg-gold" style={{ width: pct(accounts.committed) }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-charcoal" style={{ width: pct(accounts.paid) }} />
      </div>
      <div className="mt-1.5 flex gap-3 text-[0.7rem] text-slate">
        <span>
          <span className="mr-1 inline-block size-2 rounded-full bg-charcoal" />
          {amount(accounts.paid)} paid
        </span>
        <span>
          <span className="mr-1 inline-block size-2 rounded-full bg-gold" />
          {amount(accounts.committed - accounts.paid)} still to pay
        </span>
      </div>
      {accounts.toPay.length > 0 ? (
        <ul className="mt-2.5 space-y-1 text-sm">
          {accounts.toPay.slice(0, 3).map((payment) => (
            <li key={`${payment.teamId}${payment.kind}`} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-charcoal">
                {payment.team} <span className="text-slate">{payment.kind}</span>
              </span>
              <span className="text-xs text-slate">{payment.dueOn ? longDate(payment.dueOn) : "no date yet"}</span>
              <span className="text-charcoal tabular-nums">{amount(payment.amount)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

/** Around now on the day itself; before it, the start of the day. */
const AROUND = 6;

function Day({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const [minutes, setMinutes] = useState(sinceMidnight);
  useEffect(() => {
    const tick = window.setInterval(() => setMinutes(sinceMidnight()), 30_000);
    return () => window.clearInterval(tick);
  }, []);
  const blocks = useMemo(() => [...dayPlaces(doc)].map(([id, place]) => ({ id, ...place })).sort((a, b) => a.startMin - b.startMin), [doc]);
  if (blocks.length === 0) return null;
  const today = doc.event.date === todayIso();
  // The latest block under way, as a long one can still be running from earlier; between blocks, the next.
  const running = blocks.findLastIndex((block) => block.startMin <= minutes && minutes < block.endMin);
  const now = !today ? 0 : running !== -1 ? running : blocks.findIndex((block) => block.endMin > minutes);
  const from = Math.max(0, Math.min(now === -1 ? blocks.length : now, blocks.length) - 1);
  const shown = blocks.slice(from, from + AROUND);
  const rest = blocks.length - from - shown.length;
  return (
    <Card href="/timeline" title={today ? "Today" : "The day"} detail={`${blocks.length} moments, ${hhmm(blocks[0]!.startMin)} to ${hhmm(Math.max(...blocks.map((block) => block.endMin)))}`} onGo={onGo}>
      <ol className="relative space-y-1 border-l border-gold/40 pl-3">
        {shown.map((block) => {
          const live = today && block.startMin <= minutes && minutes < block.endMin;
          return (
            <li key={block.id} className={`relative text-sm ${live ? "text-charcoal" : "text-charcoal/80"}`}>
              <span
                aria-hidden
                className={`absolute top-[0.45em] -left-[1.05rem] size-2 rounded-full ${live ? "animate-pulse bg-gold shadow-[0_0_8px_rgb(212_175_55/0.9)]" : "bg-charcoal/20"}`}
              />
              <span className="mr-2 text-xs text-slate tabular-nums">{hhmm(block.startMin)}</span>
              <span className={live ? "font-medium" : ""}>{block.label}</span>
              {block.location ? <span className="text-xs text-slate"> · {block.location}</span> : null}
              {live ? <span className="ml-1.5 rounded-full bg-gold/20 px-1.5 text-[0.65rem] text-charcoal uppercase">Now</span> : null}
            </li>
          );
        })}
      </ol>
      {rest > 0 ? <p className="mt-1.5 text-xs text-slate">and {rest} more</p> : null}
    </Card>
  );
}

function sinceMidnight(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}
