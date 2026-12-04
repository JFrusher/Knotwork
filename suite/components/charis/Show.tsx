"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { Knotwork } from "@jfrusher/knotwork";
import { showsIn, type Show } from "@/lib/assistant/show";
import { dayPlaces, guestName, readCrew, readGuests, readSeating } from "@/lib/model/slices";
import { money } from "@/lib/money/money";
import { hhmm, longDate, todayIso } from "@/lib/dates";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { TableGlyph } from "./Answer";

/**
 * What Charis shows rather than tells: a table and who sits at it, every
 * table at a glance, the money, the run of the day. Drawn here from the
 * wedding as it is, names and all; she only said which to show. Each opens
 * its page in the app.
 */
export function Shows({ text, onGo }: { text: string; onGo: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const shows = showsIn(text);
  return (
    <div className="mt-3 space-y-2">
      {shows.map((show, i) => (
        <motion.div
          key={`${show.kind}${"label" in show ? show.label : ""}`}
          initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ delay: 0.1 * i, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <Shown doc={doc} show={show} onGo={onGo} />
        </motion.div>
      ))}
    </div>
  );
}

function Shown({ doc, show, onGo }: { doc: Knotwork; show: Show; onGo: () => void }) {
  if (show.kind === "table") return <OneTable doc={doc} label={show.label} onGo={onGo} />;
  if (show.kind === "tables") return <AllTables doc={doc} onGo={onGo} />;
  if (show.kind === "money") return <Money doc={doc} onGo={onGo} />;
  return <Day doc={doc} onGo={onGo} />;
}

function Card({ href, title, detail, onGo, children }: { href: string; title: string; detail: string; onGo: () => void; children: ReactNode }) {
  return (
    <div className="rounded-[1.35rem] border border-charcoal/10 bg-white/75 p-3.5 shadow-[0_1px_2px_rgb(28_25_23/0.05)]">
      <Link href={href} onClick={onGo} className="group flex items-baseline gap-2">
        <span className="font-display text-[1.05rem] text-charcoal">{title}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-slate">{detail}</span>
        <ArrowUpRight size={15} aria-label="Open" className="shrink-0 self-center text-slate/60 transition group-hover:text-gold" />
      </Link>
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
            <Link
              key={table.id}
              href={`/seating?select=${encodeURIComponent(table.id)}`}
              onClick={onGo}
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
            </Link>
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
