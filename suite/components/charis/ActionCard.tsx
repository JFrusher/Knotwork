"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Banknote, CalendarPlus, Check, Clock, ListChecks, Mail, Package, PanelsTopLeft, Wine, MessageCircle, MessageSquare, Phone, Send, Share2, Sparkles, Undo2, Utensils, type LucideIcon } from "lucide-react";
import type { Reach, Via } from "@/lib/assistant/reach";
import { planAction, type ActionId, type ActionPlan, type Steer, type Step } from "@/lib/assistant/actions";
import { useReplies } from "@/lib/rsvp/useReplies";
import { useKnotworkStore, type HistoryEntry } from "@/lib/store/useKnotworkStore";
import { TableGlyph } from "./Answer";
import { BriefBox } from "./BriefBox";
import { WishReport } from "./WishReport";
import { PinBox } from "./PinBox";
import { EMPHASES, readSeatingBrief } from "@/lib/seating/brief";
import { useEngine } from "@/lib/seating/useEngine";
import { chairsOf } from "@/apps/seating/utils/seatPositions";
import { siteOffer, useCharis } from "./useCharis";
import { readOutbox, withDrafts } from "@/lib/outbox/outbox";
import { nextTask } from "@/lib/checklist/checklist";
import { readCrew } from "@/lib/model/slices";
import { todayIso } from "@/lib/dates";

/**
 * Something Charis offers to do: the plan, step by step with a reason for each,
 * then one button. Done, it says so with a single Undo.
 *
 * The plan is worked out from the wedding as it is now, and frozen the moment
 * it is applied, so what was shown is what was done. Untick a step and the plan
 * is made again without it: the rest may land differently, and the card shows
 * where.
 */
const EASE = [0.22, 1, 0.36, 1] as const;
const SHOWN = 5;
const LAND_GAP_MS = 160;

const EMPHASIS_LABEL = { "families-tight": "Families together", "mix-sides": "Sides mixed", "even-tables": "Tables evenly filled" } as const;

export function ActionCard({ id, steer: given, turn, onNext }: { id: ActionId; steer?: Steer; turn?: number; onNext?: (task: string) => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  // Website changes: what they had done with this card before she was closed.
  const [before] = useState(() => (id === "edit-site" && turn !== undefined ? siteOffer(useCharis.getState().site, turn) : null));
  // "Try another": the next emphasis for this plan only. Nothing is saved until the plan is applied.
  const [tried, setTried] = useState(0);
  const saved = readSeatingBrief(doc).emphasis;
  const emphasis = tried === 0 ? undefined : EMPHASES[(EMPHASES.indexOf(saved) + tried) % EMPHASES.length];
  const { heard, replyLink, wait } = useReplies(doc);
  const { engine, working } = useEngine();
  const [fresh, setFresh] = useState(false);
  const steer = useMemo<Steer>(() => ({ ...given, replyLink, heard, engine, fresh, chairs: chairsOf, ...(emphasis ? { emphasis } : {}) }), [given, emphasis, replyLink, heard, engine, fresh]);
  // The steps themselves: one the plan took in only once another was left out is in neither plan once left out too.
  const [left, setLeft] = useState<Step[]>(before?.left ?? []);
  // Every step, to tick or untick; and the plan as it stands without the unticked ones.
  const full = useMemo(() => planAction(id, doc, steer), [id, doc, steer]);
  const asked = useMemo(() => (left.length ? planAction(id, doc, { ...steer, leave: left.map((s) => s.key) }) : full), [id, doc, steer, left, full]);
  const planning = working();
  // While a new plan is worked out the card keeps showing the last one, with its button off.
  const shown = useRef<{ full: ActionPlan | null; live: ActionPlan | null }>({ full: null, live: null });
  if (!planning) shown.current = { full, live: asked };
  const live = shown.current.live;
  const [done, setDone] = useState<ActionPlan | null>(null);
  // The history entry this card's change made: Undo is offered while it is still the latest.
  const [entry, setEntry] = useState<unknown>(null);
  const key = useId();
  const [dismissed, setDismissed] = useState(before?.settled ?? false);
  const [all, setAll] = useState(false);
  // The messages this card saved: "In To send" while any of them still is, through Undo and Redo alike.
  const [keptIds, setKeptIds] = useState<string[]>([]);
  const kept = useKnotworkStore((s) => readOutbox(s.doc).some((m) => keptIds.includes(m.id)));
  const plan = done ?? shown.current.full;
  const label = live ? `Charis: ${live.done.toLowerCase()}` : "";
  // Working through the checklist: once tasks are added or ticked off, the next one to do, a tap away.
  const next = useKnotworkStore((s) => (done && (done.id === "add-tasks" || done.id === "tick-tasks") ? nextTask(readCrew(s.doc), todayIso()) : null));
  const canUndo = useKnotworkStore((s) => done !== null && done.kind === "write" && entry !== null && s.past.at(-1) === entry);

  const pathname = usePathname();
  const showing = live && !done && !dismissed && live.steps.some((step) => step.table) ? live : null;

  // While the plan is on show, the tables it fills glow on the floor plan.
  useEffect(() => {
    if (!showing) return;
    const lit: Record<string, string[]> = {};
    for (const step of showing.steps) if (step.table && step.guestId) (lit[step.table.id] ??= []).push(step.guestId);
    // Keyed by card, not by action: two cards for one action each keep their own glow.
    useCharis.getState().setPreview(key, lit);
    return () => useCharis.getState().setPreview(key, null);
  }, [key, showing]);

  // Website changes on offer are drawn on the website's page, from her latest answer.
  const latest = useCharis((s) => turn !== undefined && s.turns.at(-1)?.id === turn);
  /** Told to the website's page, and kept for when this card is opened again. */
  const tellSite = (patch: Parameters<ReturnType<typeof useCharis.getState>["setSite"]>[1]) => {
    if (id === "edit-site" && turn !== undefined) useCharis.getState().setSite(turn, patch);
  };

  if (dismissed) return null;
  if (!plan) {
    // With the new seating on she offers before planning, so she says when there turns out to be nothing to do.
    const nothing = engine && (id === "seat-unseated" || id === "reseat-all");
    return planning || nothing ? (
      <p role="status" className="mt-3 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-sm text-charcoal">
        {planning ? "Trying seatings… You can carry on using the page." : "I can’t improve on the seating you have, so nothing needs to move."}
        {fresh && !planning ? (
          <button type="button" onClick={() => setFresh(false)} className="mt-1 block text-xs text-slate underline underline-offset-2 hover:text-charcoal">
            Keep people where they are instead
          </button>
        ) : null}
      </p>
    ) : null;
  }
  // No reminder to copy or keep until answers already in can be told apart.
  if (id === "chase-list" && wait && !done) return <p className="mt-2 text-sm text-slate">{wait}</p>;

  const apply = async () => {
    const plan = live;
    if (!plan) return;
    // The undo step the change makes: the card's Undo, and what she is told, follow it.
    let made: HistoryEntry | undefined;
    if (plan.kind === "write") {
      const { raw, setSlices } = useKnotworkStore.getState();
      setSlices(plan.slices(raw), { label });
      made = useKnotworkStore.getState().past.at(-1);
      setEntry(made ?? null);
      // The people she moved land on the floor plan one by one, then settle.
      const moved = plan.steps.filter((step) => step.guestId && step.table);
      useCharis.getState().setLanded(Object.fromEntries(moved.map((step, i) => [step.guestId!, i])));
      window.setTimeout(() => useCharis.getState().setLanded({}), 3000 + moved.length * LAND_GAP_MS);
    } else {
      await navigator.clipboard.writeText(plan.text);
    }
    setDone(plan);
    tellSite({ settled: true });
    // So she knows, next question, what was done: not only what she offered.
    if (turn !== undefined) useCharis.getState().pressed(turn, `${plan.done}: ${plan.steps.map((step) => step.name).join("; ")}`, made);
  };

  // Into To send, for the couple to send from there: nothing leaves until one of them presses Send.
  const keep = () => {
    const drafts = (live?.steps ?? []).flatMap((step) => (step.outgoing ? [{ ...step.outgoing, from: "charis" as const }] : []));
    const { raw, setSlices } = useKnotworkStore.getState();
    const before = new Set(readOutbox(useKnotworkStore.getState().doc).map((m) => m.id));
    setSlices([["outbox", withDrafts(raw["outbox"], drafts, new Date().toISOString())]], { label: "Charis: saved messages to To send" });
    setKeptIds(readOutbox(useKnotworkStore.getState().doc).flatMap((m) => (before.has(m.id) ? [] : [m.id])));
  };
  const keepable = live?.kind === "copy" && live.steps.some((step) => step.outgoing);

  const rows = done ? done.steps.map((step) => ({ step, left: false })) : rowsOf(plan, live, left);
  // Words for guests are read whole before they go in.
  const whole = plan.id === "edit-site";
  const steps = all || whole ? rows : rows.slice(0, SHOWN);
  const more = rows.length - steps.length;
  // A wish has no destination to point at: saving it is the whole change.
  const doable = !planning && live !== null && (live.kind === "copy" || live.id === "save-brief" || live.reorders === true || live.steps.some((step) => step.to !== null));
  // Nothing to choose between with one step, or once it is done.
  const choosing = !done && plan.steps.length > 1;
  const toggle = (step: Step) => {
    const next = left.some((s) => s.key === step.key) ? left.filter((s) => s.key !== step.key) : [...left, step];
    setLeft(next);
    tellSite({ left: next });
  };
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: EASE }}
      className="mt-3 rounded-[1.35rem] bg-gradient-to-br from-gold/70 via-gold/20 to-gold/60 p-px shadow-[0_12px_32px_-16px_rgb(212_175_55/0.7)]"
    >
      <div className="rounded-[calc(1.35rem-1px)] bg-gradient-to-b from-white to-parchment p-4">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3"
            >
              <Tick />
              <div className="min-w-0 flex-1">
                <div className="font-display text-[1.05rem] text-charcoal">{done.done}</div>
                <div className="text-xs text-slate">{done.kind === "write" ? "It's in your wedding now." : "Paste it wherever you need it."}</div>
                {done.reach ? (
                  <div className="mt-2">
                    <Reaches reach={done.reach} labelled />
                  </div>
                ) : null}
                {MADE_IN[done.id] && pathname !== MADE_IN[done.id]!.href ? (
                  <Link href={MADE_IN[done.id]!.href} className="mt-1 inline-block text-xs text-slate underline underline-offset-2 hover:text-charcoal">
                    Open {MADE_IN[done.id]!.name}
                  </Link>
                ) : null}
                {next && onNext ? (
                  <button
                    type="button"
                    onClick={() => onNext(next)}
                    className="mt-2 flex max-w-full items-center gap-1.5 rounded-full bg-charcoal px-3 py-1.5 text-sm text-parchment transition hover:bg-charcoal/90"
                  >
                    <span className="truncate">Next up: {next}</span>
                    <ArrowRight size={14} className="shrink-0" aria-hidden />
                  </button>
                ) : null}
              </div>
              {done.kind === "write" ? (
                <button
                  type="button"
                  disabled={!canUndo}
                  title={canUndo ? undefined : "Something else has changed since; use Undo in the header"}
                  onClick={() => {
                    useKnotworkStore.getState().undo();
                    setDone(null);
                    tellSite({ settled: false });
                    if (turn !== undefined) useCharis.getState().pressed(turn, null);
                  }}
                  className="flex items-center gap-1.5 rounded-full border border-charcoal/10 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold/60 disabled:opacity-40"
                >
                  <Undo2 size={14} /> Undo
                </button>
              ) : null}
            </motion.div>
          ) : (
            <motion.div key="plan" exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}>
              <div className="flex items-start gap-2.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f6e7b0] to-gold text-charcoal">
                  <Sparkles size={14} />
                </span>
                <div className="min-w-0">
                  <div className="text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">Charis can do this</div>
                  <div className="font-display text-[1.05rem] leading-snug text-charcoal">{(live ?? plan).title}</div>
                </div>
              </div>

              <ol className="mt-3 space-y-1.5">
                {steps.map(({ step, left }, i) => (
                  <motion.li
                    key={step.key}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: left ? 0.55 : 1, x: 0 }}
                    transition={{ delay: 0.15 + i * 0.07, duration: 0.35, ease: EASE }}
                    className="flex items-center gap-2.5 rounded-xl bg-stone/60 px-2.5 py-1.5"
                  >
                    {choosing ? (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={!left}
                        aria-label={`${left ? "Include" : "Leave out"} ${step.name}`}
                        onClick={() => toggle(step)}
                        className={`grid size-5 shrink-0 place-items-center rounded-md border transition ${left ? "border-charcoal/20 bg-white" : "border-gold bg-gold text-charcoal"}`}
                      >
                        {left ? null : <Check size={12} strokeWidth={3} />}
                      </button>
                    ) : null}
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white font-display text-[0.7rem] text-charcoal shadow-[0_0_0_1px_rgb(28_25_23/0.08)]">
                      {/* A job or a task is a thing to do, not a person. */}
                      {THING[plan.id] ? (() => {
                        const Icon = THING[plan.id]!;
                        return <Icon size={13} className="text-gold" aria-hidden />;
                      })() : initials(step.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm text-charcoal ${whole ? "break-words" : "truncate"}`}>{step.name}</span>
                      <span className={`block text-[0.72rem] text-slate ${whole ? "break-words whitespace-pre-line" : "truncate"}`}>{step.why}</span>
                    </span>
                    {left ? (
                      <span className="shrink-0 text-xs text-slate">Left out</span>
                    ) : step.reach?.length ? (
                      <Reaches reach={step.reach} who={step.name} />
                    ) : step.to ? (
                      <>
                        <motion.span
                          aria-hidden
                          initial={{ opacity: 0, x: -4 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.3 + i * 0.07 }}
                          className="text-gold"
                        >
                          <ArrowRight size={15} />
                        </motion.span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {step.table ? <TableGlyph seated={step.table.seated} capacity={step.table.capacity} pending={1} /> : null}
                          <span className="max-w-[8rem] truncate text-sm font-medium text-charcoal">{step.to}</span>
                        </span>
                      </>
                    ) : plan.kind === "write" ? (
                      <span className="shrink-0 text-xs text-warn">Left as is</span>
                    ) : null}
                  </motion.li>
                ))}
              </ol>
              {more > 0 ? (
                <button type="button" onClick={() => setAll(true)} className="mt-1.5 text-xs text-slate underline-offset-2 hover:underline">
                  and {more} more
                </button>
              ) : null}

              {showing ? (
                pathname === "/seating" ? (
                  <p className="mt-2 text-xs text-slate">Lit in gold on your floor plan.</p>
                ) : (
                  <Link href="/seating" className="mt-2 inline-block text-xs text-slate underline underline-offset-2 hover:text-charcoal">
                    See it on the floor plan
                  </Link>
                )
              ) : null}

              {plan.id === "edit-site" && live && latest ? (
                <Link
                  href="/website"
                  onClick={() => {
                    // Again, if they had stopped looking.
                    tellSite({ shown: true });
                    useCharis.getState().hide();
                  }}
                  className="mt-2 inline-block text-xs text-slate underline underline-offset-2 hover:text-charcoal"
                >
                  See it on your website first
                </Link>
              ) : null}

              {(live ?? plan).note ? <p className="mt-2 text-xs text-slate">{(live ?? plan).note}</p> : null}
              {engine && plan.id === "reseat-all" ? (
                <button type="button" onClick={() => setFresh(!fresh)} className="mt-1 text-xs text-slate underline underline-offset-2 hover:text-charcoal">
                  {fresh ? "Keep people where they are instead" : "Start again instead"}
                </button>
              ) : null}
              {(live ?? plan).wishes?.list.length ? <WishReport wishes={(live ?? plan).wishes!} planning={planning} /> : null}

              {plan.id === "seat-unseated" || plan.id === "reseat-all" ? (
                <>
                  <PinBox />
                  <BriefBox />
                </>
              ) : null}
              {!done && (plan.id === "seat-unseated" || plan.id === "reseat-all") ? (
                <p className="mt-2 flex items-center gap-2 text-xs text-slate">
                  Planned for: {EMPHASIS_LABEL[emphasis ?? saved]}
                  <button type="button" onClick={() => setTried(tried + 1)} className="rounded-full border border-gold/40 bg-white px-2.5 py-0.5 text-charcoal transition hover:border-gold">
                    Try another
                  </button>
                </p>
              ) : null}

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  disabled={!doable}
                  onClick={() => void apply()}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="rounded-full bg-charcoal px-4 py-2 text-sm text-parchment shadow-[0_6px_16px_-6px_rgb(28_25_23/0.6)] transition hover:bg-slate disabled:opacity-40"
                >
                  {(live ?? plan).verb}
                </motion.button>
                {live?.kind === "copy" && live.reach ? <Reaches reach={live.reach} labelled /> : null}
                {keepable ? (
                  <button
                    type="button"
                    disabled={kept}
                    onClick={keep}
                    className="flex items-center gap-1.5 rounded-full border border-charcoal/10 px-3 py-2 text-sm text-charcoal transition hover:border-gold/60 disabled:opacity-60"
                  >
                    {kept ? <Check size={14} /> : <Send size={14} />} {kept ? "In To send" : "Save to To send"}
                  </button>
                ) : null}
                {live?.kind === "copy" && canShare ? (
                  <button
                    type="button"
                    onClick={() => void navigator.share({ text: live.text }).catch(() => undefined)}
                    className="flex items-center gap-1.5 rounded-full border border-charcoal/10 px-3 py-2 text-sm text-charcoal transition hover:border-gold/60"
                  >
                    <Share2 size={14} /> Share
                  </button>
                ) : null}
                <button type="button" onClick={() => {
                    setDismissed(true);
                    tellSite({ settled: true });
                  }}
                  className="rounded-full px-3 py-2 text-sm text-slate transition hover:text-charcoal">
                  Not now
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/**
 * The steps to show before applying: what applying would do (the live plan),
 * with the ones left out still there to tick back, in the full plan's order.
 * Made again without a step, a plan can take in one it had no room for, and drop another.
 */
export function rowsOf(full: ActionPlan, live: ActionPlan | null, left: Step[]): Array<{ step: Step; left: boolean }> {
  const inFull = (key: string) => full.steps.some((p) => p.key === key);
  return [
    ...full.steps.flatMap((step) => {
      if (left.some((s) => s.key === step.key)) return [{ step, left: true }];
      const now = live?.steps.find((s) => s.key === step.key);
      return now ? [{ step: now, left: false }] : [];
    }),
    ...(live?.steps ?? []).filter((s) => !inFull(s.key)).map((step) => ({ step, left: false })),
    ...left.filter((s) => !inFull(s.key)).map((step) => ({ step, left: true })),
  ];
}

const VIA: Record<Via, { icon: LucideIcon; label: string }> = {
  email: { icon: Mail, label: "Email" },
  text: { icon: MessageSquare, label: "Text" },
  whatsapp: { icon: MessageCircle, label: "WhatsApp" },
  call: { icon: Phone, label: "Call" },
  calendar: { icon: CalendarPlus, label: "Add to calendar" },
};

/**
 * Ways out, already written: each opens their own email, messages, WhatsApp,
 * phone or calendar with it filled in, for them to send.
 */
export function Reaches({ reach, who, labelled = false }: { reach: Reach[]; who?: string; labelled?: boolean }) {
  return (
    <span className="flex shrink-0 flex-wrap items-center gap-1">
      {reach.map(({ via, href, file }) => {
        const { icon: Icon, label } = VIA[via];
        return (
          <a
            key={via}
            href={href}
            download={file}
            target={via === "whatsapp" ? "_blank" : undefined}
            rel={via === "whatsapp" ? "noreferrer" : undefined}
            aria-label={who ? `${label} ${who}` : label}
            title={who ? `${label} ${who}` : label}
            className={`flex items-center gap-1 rounded-full bg-gradient-to-br from-[#f6e7b0] to-gold text-xs font-medium text-charcoal shadow-[0_2px_8px_rgb(212_175_55/0.4)] transition hover:-translate-y-px ${labelled ? "px-3 py-1" : "size-7 justify-center"}`}
          >
            <Icon size={13} aria-hidden />
            {labelled ? label : null}
          </a>
        );
      })}
    </span>
  );
}

/** A gold circle that draws its own tick. */
function Tick() {
  return (
    <svg viewBox="0 0 32 32" className="size-9 shrink-0" aria-hidden>
      <motion.circle
        cx="16"
        cy="16"
        r="14"
        fill="#f7efd6"
        stroke="#D4AF37"
        strokeWidth="1.6"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: EASE }}
      />
      <motion.path
        d="M10 16.5l4 4 8-9"
        fill="none"
        stroke="#1C1917"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.35, duration: 0.35, ease: EASE }}
      />
    </svg>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Steps that are things, not people: an icon where the initials would go. */
const THING: Partial<Record<ActionId, LucideIcon>> = {
  "add-tasks": ListChecks,
  "tick-tasks": ListChecks,
  "crew-jobs": ListChecks,
  "planning-date": ListChecks,
  "add-moments": Clock,
  "add-jobs": ListChecks,
  "save-brief": ListChecks,
  "fill-bar": Wine,
  "seed-boxes": Package,
  "read-quote": Banknote,
  "edit-site": PanelsTopLeft,
  "lay-tables": Utensils,
};

/** Where what she made lives, to go and see it. */
const MADE_IN: Partial<Record<ActionId, { href: string; name: string }>> = {
  "add-moments": { href: "/timeline", name: "the Timeline" },
  "add-jobs": { href: "/delegation", name: "Delegation" },
  "save-brief": { href: "/seating", name: "Seating" },
  "fill-bar": { href: "/bar", name: "the drinks calculator" },
  "seed-boxes": { href: "/boxes", name: "Boxes" },
  "read-quote": { href: "/money", name: "Money" },
  "edit-site": { href: "/website", name: "your website" },
  "lay-tables": { href: "/tables", name: "Tables" },
};
