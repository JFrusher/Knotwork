"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { SliceName } from "@jfrusher/knotwork";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useCharis } from "@/components/charis/useCharis";
import { useAllow } from "@/lib/assistant/useAllow";
import { Button } from "@/components/ui/controls";
import { TOOLS } from "@/lib/tools";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import { CALCULATOR_TOOL, startBudget, startPhotos, startTables, startTimeline, wantsStarter, type Calculator, type TableShape } from "@/lib/calculators/starters";
import { photoList, type Family } from "@/lib/calculators/photos";
import { tablesFor } from "@/lib/calculators/tables";
import { dayTemplate } from "@/lib/calculators/timeline";

const FIELD = "mt-1 block min-h-11 w-full max-w-xs rounded border border-charcoal/15 bg-white px-3 text-charcoal";
const whole = (text: string) => Math.max(0, Math.floor(Number(text) || 0));

/** Where to go next from each calculator: the three things a couple who did this one usually need. */
const NEXT: Record<Calculator, Array<[href: string, what: string]>> = {
  budget: [
    ["/delegation", "Add your suppliers and what they cost"],
    ["/guests", "Put in your guest list"],
    ["/calculators/tables", "Work out your tables"],
  ],
  tables: [
    ["/guests", "Put in your guest list, then seat them"],
    ["/stationery", "Print place cards that follow the seating"],
    ["/calculators/drinks", "Work out the drinks"],
  ],
  timeline: [
    ["/delegation", "Give each part of the day to someone"],
    ["/calculators/family-photos", "Make the family photo list"],
    ["/checklist", "See what is left to do"],
  ],
  photos: [
    ["/guests", "Put in your guest list, so each photo knows who is in it"],
    ["/calculators/timeline", "Time the day"],
    ["/calculators/tables", "Work out your tables"],
  ],
  drinks: [
    ["/calculators/budget", "Split your budget"],
    ["/guests", "Put in your guest list, so the count is real"],
    ["/calculators/timeline", "Time the day"],
  ],
};

/**
 * Around the real tool: the one starter question while that part of the
 * wedding is empty, a line saying this is already their wedding with the ways
 * to make it a whole one, and where to go next.
 */
export function CalculatorFrame({ calculator, charis, children }: { calculator: Calculator; charis: boolean; children: ReactNode }) {
  const status = useKnotworkStore((s) => s.status);
  const doc = useKnotworkStore((s) => s.doc);
  if (status !== "ready") return <>{children}</>;
  return (
    <>
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {wantsStarter(calculator, doc) ? <Starter calculator={calculator} /> : null}
        <WeddingBar calculator={calculator} />
      </div>
      {children}
      <div className="mx-auto max-w-5xl px-4 pb-8 sm:px-6">
        <NextSteps calculator={calculator} charis={charis} />
      </div>
    </>
  );
}

function write(slices: Array<[SliceName, unknown]>, label: string) {
  useKnotworkStore.getState().setSlices(slices, { label });
}

function Starter({ calculator }: { calculator: Calculator }) {
  const body =
    calculator === "budget" ? <BudgetStarter /> : calculator === "tables" ? <TablesStarter /> : calculator === "timeline" ? <TimelineStarter /> : <PhotosStarter />;
  return (
    <section aria-label="Get started" className="mt-6 rounded-lg border border-gold/40 bg-parchment p-4">
      {body}
    </section>
  );
}

function NumberField({ label, value, set }: { label: string; value: number; set: (value: number) => void }) {
  return (
    <label className="block text-sm text-charcoal">
      {label}
      <input type="number" min={0} inputMode="numeric" className={FIELD} value={value} onChange={(event) => set(whole(event.target.value))} />
    </label>
  );
}

function Check({ label, checked, set }: { label: string; checked: boolean; set: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-charcoal">
      <input type="checkbox" checked={checked} onChange={(event) => set(event.target.checked)} />
      {label}
    </label>
  );
}

function BudgetStarter() {
  const [total, setTotal] = useState(20000);
  return (
    <div className="flex flex-wrap items-end gap-4">
      <NumberField label="Your total budget" value={total} set={setTotal} />
      <Button
        tone="primary"
        icon={ArrowRight}
        disabled={total <= 0}
        onClick={() => {
          const { doc, raw } = useKnotworkStore.getState();
          write(startBudget(doc, raw, total), "the budget");
        }}
      >
        Split it the usual way
      </Button>
    </div>
  );
}

function TablesStarter() {
  const [guests, setGuests] = useState(100);
  const [seats, setSeats] = useState(10);
  const [top, setTop] = useState(8);
  const [shape, setShape] = useState<TableShape>("round");
  const plan = seats > 0 ? tablesFor({ guests, seats, top }) : null;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField label="Guests" value={guests} set={setGuests} />
        <NumberField label="Seats per table" value={seats} set={setSeats} />
        <NumberField label="Seats at the top table" value={top} set={setTop} />
      </div>
      <label className="mt-4 block text-sm text-charcoal">
        Shape of the guest tables
        <select className={FIELD} value={shape} onChange={(event) => setShape(event.target.value as TableShape)}>
          <option value="round">Round</option>
          <option value="long">Long (banquet)</option>
        </select>
      </label>
      <p className="mt-4 text-charcoal" aria-live="polite">
        {plan
          ? `${plan.tables} guest ${plan.tables === 1 ? "table" : "tables"} of ${seats}${top > 0 ? ", plus the top table" : ""}. ${plan.spare} ${plan.spare === 1 ? "seat" : "seats"} spare.`
          : "A table needs at least one seat."}
      </p>
      <Button
        tone="primary"
        icon={ArrowRight}
        disabled={!plan || plan.tables < 1}
        onClick={() => {
          const { doc, raw } = useKnotworkStore.getState();
          write(startTables(doc, raw, plan!.tables, seats, shape), "the tables");
        }}
      >
        Lay them out
      </Button>
      {top > 0 ? <p className="mt-2 text-sm text-slate">Add the top table from Seating&rsquo;s palette, as long or round as yours is.</p> : null}
    </>
  );
}

function TimelineStarter() {
  const [ceremony, setCeremony] = useState("13:00");
  const [travel, setTravel] = useState(false);
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(ceremony);
  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className="block text-sm text-charcoal">
        When does the ceremony start?
        <input type="time" className={FIELD} value={ceremony} onChange={(event) => setCeremony(event.target.value)} />
      </label>
      <Check label="Guests travel to the reception" checked={travel} set={setTravel} />
      <Button
        tone="primary"
        icon={ArrowRight}
        disabled={!valid}
        onClick={() => {
          const { doc, raw } = useKnotworkStore.getState();
          write(startTimeline(doc, raw, dayTemplate({ ceremony, travel })), "the day");
        }}
      >
        Time the whole day
      </Button>
    </div>
  );
}

function PhotosStarter() {
  const partners = useKnotworkStore((s) => s.doc.event.partners);
  const family = (name: string): Family => ({ name, parents: true, siblings: true, grandparents: false });
  const [one, setOne] = useState(family(partners[0]));
  const [other, setOther] = useState(family(partners[1]));
  const [party, setParty] = useState(true);
  const named = one.name.trim() !== "" && other.name.trim() !== "";
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <FamilyFields value={one} set={setOne} />
        <FamilyFields value={other} set={setOther} />
      </div>
      <Check label="There is a wedding party (best man, bridesmaids and so on)" checked={party} set={setParty} />
      <Button
        tone="primary"
        icon={ArrowRight}
        disabled={!named}
        onClick={() => {
          const { doc, raw } = useKnotworkStore.getState();
          const shots = photoList({ ...one, name: one.name.trim() }, { ...other, name: other.name.trim() }, party);
          write(startPhotos(doc, raw, shots), "the family photos");
        }}
      >
        Make the list
      </Button>
    </>
  );
}

function FamilyFields({ value, set }: { value: Family; set: (value: Family) => void }) {
  return (
    <fieldset className="rounded border border-charcoal/15 p-4">
      <legend className="px-1 text-sm text-slate">{value.name || "A family"}</legend>
      <label className="block text-sm text-charcoal">
        Whose family (their first name)
        <input className={FIELD} maxLength={40} value={value.name} onChange={(event) => set({ ...value, name: event.target.value })} />
      </label>
      <Check label="Parents" checked={value.parents} set={(parents) => set({ ...value, parents })} />
      <Check label="Brothers and sisters" checked={value.siblings} set={(siblings) => set({ ...value, siblings })} />
      <Check label="Grandparents" checked={value.grandparents} set={(grandparents) => set({ ...value, grandparents })} />
    </fieldset>
  );
}

/** This is already their wedding: say so, and offer the two ways to make it a whole one. */
function WeddingBar({ calculator }: { calculator: Calculator }) {
  const doc = useKnotworkStore((s) => s.doc);
  const synced = useKnotworkStore((s) => s.weddingId !== null);
  const tool = TOOLS.find((candidate) => candidate.id === CALCULATOR_TOOL[calculator])!;
  const hidden = hiddenToolIds(doc).has(tool.id);
  const named = doc.event.partners.some((name) => name.trim() !== "");
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-stone/50 px-4 py-3 text-sm text-charcoal">
      <span>{synced ? "This is your wedding, kept in your account." : "Everything here is saved as your wedding, in this browser. No account needed."}</span>
      {hidden ? (
        <button
          type="button"
          className="underline underline-offset-2 hover:text-gold"
          onClick={() => {
            const { raw } = useKnotworkStore.getState();
            useKnotworkStore.getState().setSlice("tools", withTool(raw, tool.id, true), { label: `adding ${tool.name}` });
          }}
        >
          Add {tool.name} to your planner
        </button>
      ) : null}
      {named ? null : (
        <Link href="/setup" className="underline underline-offset-2 hover:text-gold">
          Add your names and date to plan the rest
        </Link>
      )}
      {synced ? null : (
        <Link href="/login" className="underline underline-offset-2 hover:text-gold">
          Sign in to keep it on every device
        </Link>
      )}
    </div>
  );
}

/** `charis`: this deployment has her; the person's own setting can still turn her off, and then nothing is offered or sent. */
function NextSteps({ calculator, charis: deployed }: { calculator: Calculator; charis: boolean }) {
  const page = usePathname();
  const charis = useCharis();
  const allow = useAllow();
  const charisOn = deployed && allow.level !== "off";
  return (
    <section aria-labelledby="next" className="mt-10 border-t border-charcoal/10 pt-6">
      <h2 id="next" className="text-lg text-charcoal">
        You might as well plan the rest while you are here
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {NEXT[calculator].map(([href, what]) => (
          <li key={href}>
            <Link href={href} className="flex min-h-11 items-center gap-2 rounded border border-charcoal/10 px-3 py-2 text-sm text-charcoal hover:border-gold">
              <ArrowRight size={14} aria-hidden className="text-slate" /> {what}
            </Link>
          </li>
        ))}
      </ul>
      {charisOn ? (
        <Button
          icon={Sparkles}
          onClick={() => {
            const { doc, raw } = useKnotworkStore.getState();
            charis.show();
            void charis.ask("What should I plan next?", doc, raw, page);
          }}
        >
          Ask Charis what to plan next
        </Button>
      ) : null}
    </section>
  );
}
