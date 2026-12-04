"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Lock } from "lucide-react";
import { assistantContext } from "@/lib/assistant/context";
import { chosen, type Mention } from "@/lib/assistant/mentions";
import { readGuests, readSeating } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { recentCodes, recoded, useCharis } from "./useCharis";

/**
 * Who Charis will read, as it is typed: each person named becomes a gold chip.
 *
 * Names never leave the device, so who someone means is settled here, where the
 * names are, not by the model guessing from codes. A name several guests share,
 * or a word that is nearly a name, opens to say which; the one Charis just
 * spoke about is picked already.
 */
export function WhoSheReads({
  draft,
  picks,
  setPicks,
}: {
  draft: string;
  picks: Record<string, string | null>;
  setPicks: (picks: Record<string, string | null>) => void;
}) {
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const turns = useCharis((s) => s.turns);
  const context = useMemo(() => assistantContext(doc, raw), [doc, raw]);
  // As the question will go: only answers whose codes still mean the same people.
  const recent = useMemo(() => recentCodes(recoded(turns, context.names, context.ids)), [turns, context]);
  // A guest added or taken away numbers the codes afresh: a choice made before may be someone else now.
  const codes = JSON.stringify(context.names);
  const was = useRef(codes);
  useEffect(() => {
    if (was.current === codes) return;
    was.current = codes;
    setPicks({});
  }, [codes, setPicks]);
  const [openKey, setOpenKey] = useState<string | null>(null);

  // One chip per name, however often it is written.
  const mentions = useMemo(() => {
    const seen = new Set<string>();
    return context.people.find(draft).filter((m) => !seen.has(m.key) && seen.add(m.key));
  }, [context, draft]);

  const where = (code: string): string => {
    if (code.startsWith("P")) return "Helping on the day";
    if (code.startsWith("C")) return "Getting married";
    const guest = readGuests(doc)[context.ids[code] ?? ""];
    const table = guest?.assignedTableId ? readSeating(doc).tables[guest.assignedTableId] : undefined;
    return table ? table.label : "No table yet";
  };
  const pick = (key: string, code: string | null) => {
    setPicks({ ...picks, [key]: code });
    setOpenKey(null);
  };

  return (
    <AnimatePresence initial={false}>
      {mentions.length > 0 ? (
        <motion.div
          key="who"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-visible"
        >
          <div className="flex flex-wrap items-center gap-1.5 px-1 pb-2">
            <span className="flex items-center gap-1 text-[0.7rem] text-slate/80" title="Charis sees a code for each person, never their name">
              <Lock size={11} aria-hidden /> She reads
            </span>
            {mentions.map((mention) => (
              <Chip
                key={mention.key}
                mention={mention}
                codes={chosen(mention, picks, recent)}
                names={context.names}
                where={where}
                open={openKey === mention.key}
                onToggle={() => setOpenKey(openKey === mention.key ? null : mention.key)}
                onPick={(code) => pick(mention.key, code)}
              />
            ))}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function Chip(props: {
  mention: Mention;
  codes: string[] | null;
  names: Record<string, string>;
  where: (code: string) => string;
  open: boolean;
  onToggle: () => void;
  onPick: (code: string | null) => void;
}) {
  const { mention, codes, names, where } = props;
  const choosable = mention.guess || (mention.codes.length > 1 && !mention.plural);
  const one = codes?.length === 1 ? codes[0]! : null;
  const typed = mention.key.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

  const face =
    codes === null ? (
      <span className="text-slate line-through decoration-slate/50">{typed}</span>
    ) : one ? (
      <>
        <span className="grid size-5 place-items-center rounded-full bg-gradient-to-br from-[#f3e6bd] to-[#e2c46e] font-display text-[0.6rem] text-charcoal">
          {initials(names[one] ?? "")}
        </span>
        <span className="max-w-[11rem] truncate">{names[one]}</span>
        {mention.guess ? <span className="text-slate/70">?</span> : null}
      </>
    ) : (
      <>
        <span>{mention.plural ? `The ${typed}` : typed}</span>
        <span className="text-slate/80">· {codes.length} guests</span>
      </>
    );

  const tone =
    codes !== null && codes.length > 1 && !mention.plural
      ? "border-gold bg-gold/15"
      : mention.guess
        ? "border-dashed border-gold/70 bg-white"
        : "border-gold/40 bg-white";

  return (
    <span
      className="relative"
      // Escape and clicking away close the list, not Charis.
      onKeyDown={(event) => {
        if (event.key === "Escape" && props.open) {
          event.stopPropagation();
          props.onToggle();
        }
      }}
      onBlur={(event) => {
        if (props.open && !event.currentTarget.contains(event.relatedTarget)) props.onToggle();
      }}
    >
      <motion.button
        type="button"
        layout
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        disabled={!choosable}
        onClick={props.onToggle}
        aria-expanded={choosable ? props.open : undefined}
        aria-label={choosable ? `${typed}: choose who you mean` : undefined}
        className={`flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-1 text-xs text-charcoal transition enabled:hover:border-gold disabled:cursor-default ${tone}`}
      >
        {face}
        {choosable ? <ChevronDown size={12} aria-hidden className="text-slate" /> : null}
      </motion.button>
      <AnimatePresence>
        {props.open ? (
          <motion.ul
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="absolute bottom-full left-0 z-10 mb-1.5 max-h-56 w-64 overflow-y-auto rounded-2xl border border-charcoal/10 bg-white p-1 shadow-[0_12px_32px_-12px_rgb(28_25_23/0.35)]"
          >
            <li className="px-2.5 pt-1.5 pb-1 text-[0.65rem] tracking-[0.12em] text-slate/80 uppercase">
              {mention.guess ? `Did you mean` : `Which ${typed}?`}
            </li>
            {mention.codes.map((code) => (
              <li key={code}>
                <button
                  type="button"
                  onClick={() => props.onPick(code)}
                  className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-stone ${code === one ? "bg-stone/70" : ""}`}
                >
                  <span className="min-w-0 flex-1 truncate text-charcoal">{names[code]}</span>
                  <span className="shrink-0 text-xs text-slate">{where(code)}</span>
                </button>
              </li>
            ))}
            {mention.guess ? (
              <li>
                <button type="button" onClick={() => props.onPick(null)} className="w-full rounded-xl px-2.5 py-1.5 text-left text-sm text-slate hover:bg-stone">
                  Not a guest
                </button>
              </li>
            ) : null}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </span>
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
