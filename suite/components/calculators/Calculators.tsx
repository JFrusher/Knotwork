"use client";

import Link from "next/link";
import { useState } from "react";
import { splitBudget } from "@/lib/calculators/budget";
import { handoffHref, type Handoff } from "@/lib/calculators/handoff";
import { photoList, type Family } from "@/lib/calculators/photos";
import { tablesFor } from "@/lib/calculators/tables";
import { dayTemplate } from "@/lib/calculators/timeline";

/** The public calculators: held in the page alone, nothing stored or sent until the person follows the keep link. */

const FIELD = "mt-1 block min-h-11 w-full max-w-xs rounded border border-stone bg-white px-3 text-charcoal";
const whole = (text: string) => Math.max(0, Math.floor(Number(text) || 0));

function NumberField({ label, value, set }: { label: string; value: number; set: (value: number) => void }) {
  return (
    <label className="block">
      {label}
      <input type="number" min={0} inputMode="numeric" className={FIELD} value={value} onChange={(event) => set(whole(event.target.value))} />
    </label>
  );
}

function Check({ label, checked, set }: { label: string; checked: boolean; set: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(event) => set(event.target.checked)} />
      {label}
    </label>
  );
}

function Keep({ handoff, children }: { handoff: Handoff | null; children: React.ReactNode }) {
  if (!handoff) return null;
  return (
    <p className="mt-8">
      <Link href={handoffHref(handoff)} className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-charcoal">
        {children}
      </Link>
      <span className="block text-sm text-slate">Free, no sign-up. It asks before it adds anything.</span>
    </p>
  );
}

export function BudgetCalculator() {
  const [total, setTotal] = useState(20000);
  const [guests, setGuests] = useState(80);
  const { lines, perGuest } = splitBudget(total, guests);
  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <NumberField label="Total budget" value={total} set={setTotal} />
        <NumberField label="Guests" value={guests} set={setGuests} />
      </div>
      <table className="mt-8 w-full max-w-xl text-left">
        <thead>
          <tr className="border-b border-stone">
            <th className="py-2">What</th>
            <th className="py-2 text-right">Share</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.what} className="border-b border-stone/50">
              <td className="py-2">{line.what}</td>
              <td className="py-2 text-right">{line.percent}%</td>
              <td className="py-2 text-right">{line.amount.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {perGuest !== null ? <p className="mt-4 text-slate">About {perGuest.toLocaleString()} per guest.</p> : null}
      <Keep handoff={total > 0 && total <= 100_000_000 ? { kind: "budget", budget: total } : null}>Keep this budget in your wedding&rsquo;s Money</Keep>
    </>
  );
}

export function TimelineTemplate() {
  const [ceremony, setCeremony] = useState("13:00");
  const [travel, setTravel] = useState(false);
  const moments = /^([01]\d|2[0-3]):[0-5]\d$/.test(ceremony) ? dayTemplate({ ceremony, travel }) : [];
  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <label className="block">
          Ceremony starts
          <input type="time" className={FIELD} value={ceremony} onChange={(event) => setCeremony(event.target.value)} />
        </label>
        <Check label="Guests travel between ceremony and reception" checked={travel} set={setTravel} />
      </div>
      <ol className="mt-8 max-w-xl">
        {moments.map(([time, what]) => (
          <li key={what} className="flex gap-4 border-b border-stone/50 py-2">
            <span className="w-14 tabular-nums text-slate">{time}</span>
            {what}
          </li>
        ))}
      </ol>
      <Keep handoff={moments.length ? { kind: "moments", moments } : null}>Keep this day in your wedding&rsquo;s Timeline</Keep>
    </>
  );
}

export function TableCalculator() {
  const [guests, setGuests] = useState(100);
  const [seats, setSeats] = useState(10);
  const [top, setTop] = useState(8);
  const plan = seats > 0 ? tablesFor({ guests, seats, top }) : null;
  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <NumberField label="Guests" value={guests} set={setGuests} />
        <NumberField label="Seats per table" value={seats} set={setSeats} />
        <NumberField label="Seats at the top table" value={top} set={setTop} />
      </div>
      {plan ? (
        <p className="mt-8 text-xl" aria-live="polite">
          {plan.tables} guest {plan.tables === 1 ? "table" : "tables"} of {seats}
          {top > 0 ? ", plus the top table" : ""}. {plan.spare} {plan.spare === 1 ? "seat" : "seats"} spare.
        </p>
      ) : (
        <p className="mt-8 text-slate">A table needs at least one seat.</p>
      )}
      <Keep handoff={plan && plan.tables > 0 && plan.tables <= 60 && seats <= 30 ? { kind: "tables", tables: plan.tables, seats } : null}>
        Lay these tables out in your wedding&rsquo;s Seating
      </Keep>
    </>
  );
}

const family = (name: string): Family => ({ name, parents: true, siblings: true, grandparents: false });

function FamilyFields({ value, set }: { value: Family; set: (value: Family) => void }) {
  return (
    <fieldset className="rounded border border-stone p-4">
      <legend className="px-1">{value.name || "Family"}</legend>
      <label className="block">
        Whose family
        <input className={FIELD} maxLength={40} value={value.name} onChange={(event) => set({ ...value, name: event.target.value })} />
      </label>
      <Check label="Parents" checked={value.parents} set={(parents) => set({ ...value, parents })} />
      <Check label="Brothers and sisters" checked={value.siblings} set={(siblings) => set({ ...value, siblings })} />
      <Check label="Grandparents" checked={value.grandparents} set={(grandparents) => set({ ...value, grandparents })} />
    </fieldset>
  );
}

export function FamilyPhotoList() {
  const [one, setOne] = useState(family("Sam"));
  const [other, setOther] = useState(family("Alex"));
  const [party, setParty] = useState(true);
  const shots =
    one.name.trim() && other.name.trim() ? photoList({ ...one, name: one.name.trim() }, { ...other, name: other.name.trim() }, party) : [];
  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <FamilyFields value={one} set={setOne} />
        <FamilyFields value={other} set={setOther} />
      </div>
      <Check label="There is a wedding party (best man, bridesmaids and so on)" checked={party} set={setParty} />
      <ol className="mt-8 max-w-xl list-decimal pl-6">
        {shots.map((shot, i) => (
          <li key={i} className="py-1">
            {shot}
          </li>
        ))}
      </ol>
      <Keep handoff={shots.length ? { kind: "shots", shots } : null}>Keep this list in your wedding&rsquo;s Group shots</Keep>
    </>
  );
}
