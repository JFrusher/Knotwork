"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ListChecks, Sparkles, Undo2 } from "lucide-react";
import { planAction, type ActionId, type ActionPlan, type Steer } from "@/lib/assistant/actions";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { TableGlyph } from "./Answer";
import { useCharis } from "./useCharis";

/**
 * Something Charis offers to do: the plan, step by step with a reason for each,
 * then one button. Done, it says so with a single Undo.
 *
 * The plan is worked out from the wedding as it is now, and frozen the moment
 * it is applied, so what was shown is what was done.
 */
const EASE = [0.22, 1, 0.36, 1] as const;
const SHOWN = 5;
const LAND_GAP_MS = 160;

export function ActionCard({ id, steer }: { id: ActionId; steer?: Steer }) {
  const doc = useKnotworkStore((s) => s.doc);
  const live = useMemo(() => planAction(id, doc, steer), [id, doc, steer]);
  const [done, setDone] = useState<ActionPlan | null>(null);
  // The history entry this card's change made: Undo is offered while it is still the latest.
  const [entry, setEntry] = useState<unknown>(null);
  const key = useId();
  const [dismissed, setDismissed] = useState(false);
  const [all, setAll] = useState(false);
  const plan = done ?? live;
  const label = plan ? `Charis: ${plan.done.toLowerCase()}` : "";
  const canUndo = useKnotworkStore((s) => done !== null && done.kind === "write" && entry !== null && s.past.at(-1) === entry);

  const pathname = usePathname();
  const showing = plan && !done && !dismissed && plan.steps.some((step) => step.table) ? plan : null;

  // While the plan is on show, the tables it fills glow on the floor plan.
  useEffect(() => {
    if (!showing) return;
    const lit: Record<string, string[]> = {};
    for (const step of showing.steps) if (step.table) (lit[step.table.id] ??= []).push(step.name);
    // Keyed by card, not by action: two cards for one action each keep their own glow.
    useCharis.getState().setPreview(key, lit);
    return () => useCharis.getState().setPreview(key, null);
  }, [key, showing]);

  if (!plan || dismissed) return null;

  const apply = async () => {
    if (plan.kind === "write") {
      const { raw, setSlices } = useKnotworkStore.getState();
      setSlices(plan.slices(raw), { label });
      setEntry(useKnotworkStore.getState().past.at(-1) ?? null);
      // The people she moved land on the floor plan one by one, then settle.
      const moved = plan.steps.filter((step) => step.guestId && step.table);
      useCharis.getState().setLanded(Object.fromEntries(moved.map((step, i) => [step.guestId!, i])));
      window.setTimeout(() => useCharis.getState().setLanded({}), 3000 + moved.length * LAND_GAP_MS);
    } else {
      await navigator.clipboard.writeText(plan.text);
    }
    setDone(plan);
  };

  const steps = all ? plan.steps : plan.steps.slice(0, SHOWN);
  const more = plan.steps.length - steps.length;
  const doable = plan.kind === "copy" || plan.steps.some((step) => step.to !== null);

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
              </div>
              {done.kind === "write" ? (
                <button
                  type="button"
                  disabled={!canUndo}
                  title={canUndo ? undefined : "Something else has changed since; use Undo in the header"}
                  onClick={() => {
                    useKnotworkStore.getState().undo();
                    setDone(null);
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
                  <div className="font-display text-[1.05rem] leading-snug text-charcoal">{plan.title}</div>
                </div>
              </div>

              <ol className="mt-3 space-y-1.5">
                {steps.map((step, i) => (
                  <motion.li
                    key={`${step.name}-${i}`}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.15 + i * 0.07, duration: 0.35, ease: EASE }}
                    className="flex items-center gap-2.5 rounded-xl bg-stone/60 px-2.5 py-1.5"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white font-display text-[0.7rem] text-charcoal shadow-[0_0_0_1px_rgb(28_25_23/0.08)]">
                      {/* A job or a task is a thing to do, not a person. */}
                      {plan.id === "add-tasks" || plan.id === "crew-jobs" ? <ListChecks size={13} className="text-gold" aria-hidden /> : initials(step.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-charcoal">{step.name}</span>
                      <span className="block truncate text-[0.72rem] text-slate">{step.why}</span>
                    </span>
                    {step.href ? (
                      <a
                        href={step.href}
                        className="shrink-0 rounded-full bg-gradient-to-br from-[#f6e7b0] to-gold px-3 py-1 text-xs font-medium text-charcoal shadow-[0_2px_8px_rgb(212_175_55/0.4)] transition hover:-translate-y-px"
                      >
                        {step.to}
                      </a>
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

              <div className="mt-3.5 flex items-center gap-2">
                <motion.button
                  type="button"
                  disabled={!doable}
                  onClick={() => void apply()}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="rounded-full bg-charcoal px-4 py-2 text-sm text-parchment shadow-[0_6px_16px_-6px_rgb(28_25_23/0.6)] transition hover:bg-slate disabled:opacity-40"
                >
                  {plan.verb}
                </motion.button>
                <button type="button" onClick={() => setDismissed(true)} className="rounded-full px-3 py-2 text-sm text-slate transition hover:text-charcoal">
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
