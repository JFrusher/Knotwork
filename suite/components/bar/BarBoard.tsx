"use client";

import { madeWith } from "@/lib/madeWith";
import { useState } from "react";
import type { Knotwork } from "@jfrusher/knotwork";
import { FileSpreadsheet, ListChecks, RotateCcw } from "lucide-react";
import { Button, Check, Panel, Segmented, SelectField } from "@/components/ui/controls";
import { NumberInput } from "@/components/ui/NumberInput";
import { ToolUndo } from "@/components/shell/ToolUndo";
import {
  chooseKind,
  resetMix,
  setCrowd,
  setFigure,
  setHave,
  setPeople,
  setPrice,
  setShare,
  setShop,
  setSpan,
  setWholeCases,
} from "@/lib/bar/actions";
import { hoursFromTheDay } from "@/lib/bar/fromTheDay";
import { dayPlaces } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { formatClock } from "@/lib/minutes";
import { CROWD_NAMES, FIGURE_DEFAULTS, KIND_NAMES, MIXES, SHOP_NAMES } from "@/lib/bar/defaults";
import { buyWords, forWords, shoppingCsv, shoppingList, spendWords } from "@/lib/bar/rows";
import { barSum, figure, listedEvening, mixOf, type BarSum, type LineSum } from "@/lib/bar/sum";
import { download } from "@/lib/data/file";
import { useBar, useEvent, useStatus, useWriters } from "@/lib/model/useSuite";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { BAR_KINDS, CROWDS, POURS, SHOPS, type Bar, type BarKind, type Figure, type MixedPart, type Pour } from "@/lib/model/types";
import { reportError } from "@/lib/sentry/report";
import { useCash } from "@/lib/money/useCash";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal tabular-nums focus:border-gold";

const number = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });

const PART_WORDS: Record<MixedPart, string> = { reception: "at the reception", evening: "in the evening" };

const pourName = (kind: BarKind, pour: Pour): string =>
  ({ fizz: "Fizz", wine: "Wine", beer: "Beer and cider", spirit: kind === "cocktails" ? "Cocktails" : "Spirits" })[pour];

/**
 * The drinks a couple buys themselves: how much of each, in what a UK shop
 * sells, and roughly what it costs. Every figure the sum uses is on screen,
 * changeable, and put back in one click. It keeps no copy: the amounts are
 * worked out from the guest list and the figures on every render.
 */
export function BarBoard() {
  const status = useStatus();
  const bar = useBar();
  const sum = useKnotworkStore((s) => barSum(s.doc));
  const doc = useKnotworkStore((s) => s.doc);
  const event = useEvent();
  const { setBar } = useWriters();

  if (status !== "ready") return null;

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-var(--shell-header-h))] lg:flex-row">
      <ToolUndo />
      <BarSheet bar={bar} sum={sum} doc={doc} coupleNames={event.coupleNames} write={(next, label) => setBar(next, { label })} />
    </div>
  );
}

/**
 * The figures and what to buy.
 */
export function BarSheet({
  bar,
  sum,
  doc,
  coupleNames,
  write,
}: {
  bar: Bar;
  sum: BarSum;
  doc: Knotwork;
  coupleNames: string;
  write: (next: Bar, label: string) => void;
}) {
  const [note, setNote] = useState<string | null>(null);

  const stem = (coupleNames || "wedding").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wedding";
  const print = async () => {
    setNote(null);
    try {
      const [{ renderShoppingList }, { browserFontSource }] = await Promise.all([
        import("@/lib/bar/render/pdf/shoppingList"),
        import("@/lib/pdf/fontSource"),
      ]);
      const bytes = await renderShoppingList(shoppingList(bar, sum), {
        fontSource: browserFontSource(),
        coupleNames,
        forWhom: forWords(sum),
        spend: spendWords(sum, doc.event),
        generatedOn: madeWith(),
      });
      download(`${stem}-drinks.pdf`, new Blob([bytes as BlobPart], { type: "application/pdf" }));
    } catch (cause) {
      reportError(cause, "drinks PDF");
      setNote(cause instanceof Error ? cause.message : "The page could not be made.");
    }
  };

  const { heads, each } = sum;
  // What a figure is until one is typed: fixed, except the evening guests, who are on the list.
  const late = listedEvening(doc);
  const nobody = heads.people + heads.evening === 0;
  // On a phone the figures are folded. Decided once: with nobody to buy for they start open, and typing a number must not close them.
  const [open, setOpen] = useState(nobody);

  const field = (id: Figure) => (
    <FigureField
      key={id}
      bar={bar}
      id={id}
      usual={id === "eveningGuests" && late > 0 ? late : FIGURE_DEFAULTS[id].value}
      onChange={(value) => write(setFigure(bar, id, value), value === null ? "putting a figure back" : "a figure for the bar")}
    />
  );

  return (
    <>
      <div data-tour="bar.figures" className="overflow-y-auto border-charcoal/10 p-4 lg:w-[26rem] lg:shrink-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-charcoal/10 bg-stone/60 px-4 py-2 lg:hidden">
          <p className="text-sm text-charcoal">
            {KIND_NAMES[bar.kind]} · {forWords(sum)} · {CROWD_NAMES[bar.crowd]}
          </p>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="min-h-11 shrink-0 rounded border border-charcoal/15 bg-parchment px-3 text-sm text-charcoal hover:border-charcoal/40"
          >
            {open ? "Done" : "Change"}
          </button>
        </div>
        <div className={open ? "max-lg:mt-4" : "max-lg:hidden"}>
        <h2 className="mb-4 font-display text-2xl text-charcoal">The figures</h2>
        <Panel title="Who">
          <div className="flex items-center justify-between gap-2 text-sm text-charcoal">
            <span>Coming</span>
            <NumberInput
              label="How many are coming"
              value={bar.people}
              placeholder={String(heads.listed)}
              onCommit={(people) => write(setPeople(bar, people), "how many are coming")}
              className={`${CONTROL} w-20`}
            />
          </div>
          {doc && <p className="mt-1 text-xs text-slate">
            {heads.typed ? (
              <>
                Typed: the guest list has {heads.listed}.{" "}
                <button type="button" onClick={() => write(setPeople(bar, null), "how many are coming")} className="underline hover:text-charcoal">
                  Use the guest list
                </button>
              </>
            ) : (
              "From the guest list: everyone who has not said no, evening-only guests aside."
            )}
          </p>}
          <div className="mt-3 flex flex-col gap-2">
            {field("eveningGuests")}
            {field("notDrinkingPct")}
          </div>
          <p className="mt-2 text-xs text-slate">
            {heads.drinking} drinking alcohol, {heads.notDrinking} on soft drinks — children, drivers, and anyone who doesn&rsquo;t.
          </p>
        </Panel>

        <Panel title="The bar">
          <SelectField
            label="What kind of bar"
            value={bar.kind}
            onChange={(kind) => write(chooseKind(bar, kind), "the kind of bar")}
            options={BAR_KINDS.map((kind) => ({ value: kind, label: KIND_NAMES[kind] }))}
          />
          <p className="mt-3 mb-1 text-xs text-slate">How much this crowd drinks</p>
          <Segmented value={bar.crowd} onChange={(crowd) => write(setCrowd(bar, crowd), "the crowd")} options={CROWDS.map((crowd) => ({ value: crowd, label: CROWD_NAMES[crowd] }))} />
        </Panel>

        <Panel title="The day">
          <p className="mb-2 text-xs text-slate">Drinks each, for those drinking. Set a part to nothing if you are not buying for it — a venue&rsquo;s own bar.</p>
          <div className="flex flex-col gap-2">
            <HoursField part="reception" bar={bar} doc={doc} typed={field("receptionHours")} onChange={write} />
            {field("receptionPerHour")}
            <Each>{number(each.reception)} each at the reception</Each>
            {field("toastGlasses")}
            {field("mealGlasses")}
            <HoursField part="evening" bar={bar} doc={doc} typed={field("eveningHours")} onChange={write} />
            {field("eveningPerHour")}
            <Each>{number(each.evening)} each in the evening</Each>
          </div>
        </Panel>

        <Panel title="What is poured">
          <p className="mb-2 text-xs text-slate">The toast is fizz and the meal is wine. The reception and the evening pour a mix, in shares.</p>
          {(["reception", "evening"] as const).map((part) => (
            <MixFields key={part} bar={bar} part={part} onChange={write} />
          ))}
        </Panel>

        <Panel title="Glasses and measures">
          <div className="flex flex-col gap-2">
            {field("fizzGlassMl")}
            {field("wineGlassMl")}
            {field("redPct")}
            {field("spiritMl")}
            {field("mixerMl")}
            {field("softMl")}
            {field("iceKg")}
          </div>
        </Panel>
        </div>
      </div>

      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl text-charcoal">What to buy</h2>
          <Check
            label="Round up to whole cases, for sale or return"
            checked={bar.wholeCases}
            onChange={(on) => write(setWholeCases(bar, on), "whole cases")}
          />
        </div>

        {nobody ? (
          <p className="mt-4 text-sm text-slate">Nobody to buy for yet. Add the guests, or type how many are coming.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
            <table aria-label="What to buy" className="mt-4 w-full text-sm max-lg:block">
              <thead className="max-lg:hidden">
                <tr className="border-b border-charcoal/10 text-left text-xs tracking-wide text-slate">
                  <th className="py-1.5 font-normal">Drink</th>
                  <th className="py-1.5 font-normal whitespace-nowrap">Comes to</th>
                  <th className="py-1.5 font-normal">Have</th>
                  <th className="py-1.5 font-normal">To buy</th>
                  <th className="py-1.5 font-normal">Price</th>
                  <th className="py-1.5 text-right font-normal">Cost</th>
                  <th className="py-1.5 pl-3 font-normal">Where</th>
                </tr>
              </thead>
              <tbody className="max-lg:block">
                {sum.lines.map((line) => (
                  <LineRow key={line.line} bar={bar} line={line} onChange={write} />
                ))}
              </tbody>
            </table>
            </div>
            <p className="mt-4 text-sm text-charcoal">{spendWords(sum, doc.event)}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button icon={ListChecks} onClick={() => void print()}>
                Shopping list
              </Button>
              <Button icon={FileSpreadsheet} onClick={() => download(`${stem}-drinks.csv`, shoppingCsv(shoppingList(bar, sum)), "text/csv")}>
                CSV
              </Button>
            </div>
            {note && (
              <p role="status" className="mt-2 text-xs text-danger">
                {note}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}

const hm = (hours: number) => {
  const minutes = Math.round(hours * 60);
  return minutes % 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes / 60}h`;
};

/**
 * A part's hours: typed, or read from the Timeline's blocks, first to last.
 * The Bar keeps which blocks, so moving them on the Timeline changes this.
 */
function HoursField({
  part,
  bar,
  doc,
  typed,
  onChange,
}: {
  part: MixedPart;
  bar: Bar;
  doc: Parameters<typeof dayPlaces>[0];
  typed: React.ReactNode;
  onChange: (next: Bar, label: string) => void;
}) {
  if (hiddenToolIds(doc).has("timeline")) return <>{typed}</>;
  const blocks = [...dayPlaces(doc).entries()].sort(([, a], [, b]) => a.startMin - b.startMin);
  if (blocks.length === 0) return <>{typed}</>;
  const span = bar.spans[part];
  const day = hoursFromTheDay(doc)[part];
  const startOf = (id: string) => dayPlaces(doc).get(id)?.startMin ?? -1;
  const pick = (from: string, to: string) => onChange(setSpan(bar, part, from ? { from, to: to && startOf(to) >= startOf(from) ? to : from } : null), "the hours from the day");
  const words = PART_WORDS[part].replace(/^(at|in) /, "");

  return (
    <div className="flex flex-col gap-1">
      {day.hours === null ? typed : null}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate">
        <span>From the Timeline</span>
        <select aria-label={`Hours of ${words} from`} value={span?.from ?? ""} onChange={(e) => pick(e.target.value, span?.to ?? "")} className={CONTROL}>
          <option value="">No, type the hours</option>
          {blocks.map(([id, place]) => (
            <option key={id} value={id}>
              {formatClock(place.startMin)} {place.label}
            </option>
          ))}
        </select>
        {span ? (
          <>
            <span>to the end of</span>
            <select aria-label={`Hours of ${words} to`} value={span.to} onChange={(e) => pick(span.from, e.target.value)} className={CONTROL}>
              {blocks
                .filter(([id]) => startOf(id) >= startOf(span.from))
                .map(([id, place]) => (
                  <option key={id} value={id}>
                    {place.label}
                  </option>
                ))}
            </select>
          </>
        ) : null}
      </div>
      {day.hours !== null ? (
        <p role="status" className="text-xs text-slate">
          {hm(day.hours)} {PART_WORDS[part]}, from the Timeline.
        </p>
      ) : day.lost ? (
        <p role="status" className="text-xs text-danger">
          Its part of the day is no longer on the Timeline, so the typed hours are used.
        </p>
      ) : day.outOfOrder ? (
        <p role="status" className="text-xs text-danger">
          Its first block now comes after its last, so the typed hours are used until they are picked again.
        </p>
      ) : null}
    </div>
  );
}

function Each({ children }: { children: React.ReactNode }) {
  return <p className="-mt-1 text-right text-xs text-slate">{children}</p>;
}

/** One figure: its value, and — when changed — what it usually is, and a way back to it. */
function FigureField({ bar, id, usual, onChange }: { bar: Bar; id: Figure; usual: number; onChange: (value: number | null) => void }) {
  const info = FIGURE_DEFAULTS[id];
  const changed = bar.figures[id] !== undefined;
  return (
    <div className="flex items-center gap-2 text-sm text-charcoal">
      <span className="min-w-0 flex-1">{info.label}</span>
      {changed && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`Put ${info.label.toLowerCase()} back to ${usual}`}
          title={`Usually ${usual}`}
          className="inline-flex items-center gap-1 text-xs text-slate hover:text-charcoal"
        >
          <RotateCcw size={11} aria-hidden />
          {usual}
        </button>
      )}
      <NumberInput
        label={info.label}
        value={changed ? figure(bar, id) : usual}
        step={info.step}
        onCommit={onChange}
        className={`${CONTROL} w-20 ${changed ? "border-gold" : ""}`}
      />
      <span className="w-12 text-xs text-slate">{info.unit}</span>
    </div>
  );
}

function MixFields({ bar, part, onChange }: { bar: Bar; part: MixedPart; onChange: (next: Bar, label: string) => void }) {
  const mix = mixOf(bar, part);
  const total = POURS.reduce((sum, pour) => sum + mix[pour], 0);
  const changed = bar.mix[part] !== undefined;
  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center justify-between text-xs text-slate">
        <span>Poured {PART_WORDS[part]}</span>
        {changed && (
          <button type="button" onClick={() => onChange(resetMix(bar, part), "what is poured")} className="inline-flex items-center gap-1 hover:text-charcoal">
            <RotateCcw size={11} aria-hidden />
            {KIND_NAMES[bar.kind]}&rsquo;s mix
          </button>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {POURS.map((pour) => (
          <label key={pour} className="text-xs text-slate">
            {pourName(bar.kind, pour)}
            <NumberInput
              label={`${pourName(bar.kind, pour)} ${PART_WORDS[part]}, in percent`}
              value={mix[pour]}
              onCommit={(value) => onChange(setShare(bar, part, pour, value ?? MIXES[bar.kind][part][pour]), "what is poured")}
              className={`${CONTROL} mt-0.5 w-full ${changed ? "border-gold" : ""}`}
            />
          </label>
        ))}
      </div>
      {total !== 100 && total > 0 && <p className="mt-1 text-xs text-slate">These add up to {total}: each is taken as its share of that.</p>}
      {total === 0 && <p className="mt-1 text-xs text-slate">Nothing poured {PART_WORDS[part]}.</p>}
    </div>
  );
}

/** A row of the table on a laptop. On a phone, name, amount and cost, with the rest opened by the name. */
function LineRow({ bar, line, onChange }: { bar: Bar; line: LineSum; onChange: (next: Bar, label: string) => void }) {
  const [open, setOpen] = useState(false);
  const cash = useCash();
  const { info } = line;
  const { amount, cases } = buyWords(bar, line);
  const folded = open ? "max-lg:order-last max-lg:flex max-lg:w-full max-lg:items-center max-lg:gap-2" : "max-lg:hidden";
  const label = "text-xs text-slate lg:hidden";
  return (
    <tr className="border-b border-charcoal/5 align-middle max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-3 max-lg:py-1">
      <td className="py-1.5 pr-2 text-charcoal max-lg:min-w-0 max-lg:flex-1">
        <span className="max-lg:hidden">{line.name}</span>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 w-full text-left lg:hidden">
          {line.name}
          <span className="block text-xs text-slate">{[amount || "None to buy", cases].filter(Boolean).join(" · ")}</span>
        </button>
      </td>
      <td className={`py-1.5 pr-2 text-slate tabular-nums ${folded}`}>
        <span className={label}>Comes to</span>
        {line.needed === 0 ? "None" : `${Math.ceil(line.needed)} ${info.units}`}
      </td>
      <td className={`py-1.5 pr-2 ${folded}`}>
        <span className={label}>Have</span>
        <NumberInput
          label={`${line.name} you already have, in ${info.units}`}
          value={line.have === 0 ? null : line.have}
          onCommit={(have) => onChange(setHave(bar, line.line, have), "what you already have")}
          className={`${CONTROL} w-16`}
        />
      </td>
      <td className="py-1.5 pr-2 text-charcoal tabular-nums max-lg:hidden">
        {amount || "—"}
        {cases && <span className="block text-xs text-slate">{cases}</span>}
      </td>
      <td className={`py-1.5 pr-2 whitespace-nowrap ${folded}`}>
        <span className={label}>Price</span>
        <NumberInput
          label={`Price of ${line.name.toLowerCase()}, ${info.priceWords}`}
          value={line.price}
          step={0.01}
          onCommit={(price) => onChange(setPrice(bar, line.line, price), "a price")}
          className={`${CONTROL} w-20`}
        />
        <span className="ml-1 text-xs text-slate">{info.per}</span>
      </td>
      <td className="py-1.5 text-right text-charcoal tabular-nums">
        {line.cost === null ? line.buy > 0 && <span className="text-slate lg:hidden">no price</span> : cash(Math.round(line.cost))}
      </td>
      <td className={`py-1.5 pl-3 max-lg:pl-0 ${folded}`}>
        <span className={label}>Where</span>
        <select
          aria-label={`Where ${line.name.toLowerCase()} is bought`}
          value={line.shop}
          onChange={(event) => onChange(setShop(bar, line.line, event.target.value as typeof line.shop), "where it is bought")}
          className={CONTROL}
        >
          {SHOPS.map((shop) => (
            <option key={shop} value={shop}>
              {SHOP_NAMES[shop]}
            </option>
          ))}
        </select>
      </td>
    </tr>
  );
}
