"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { Knotwork } from "@jfrusher/knotwork";
import { entries, type Entry } from "@/lib/palette/search";
import { readSeating } from "@/lib/model/slices";

/**
 * One of Charis's answers: a few lines of text, then a card for each guest,
 * table, part of the day or job she named, each opening that thing in the app.
 */
export function AnswerText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-2.5">
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((line) => line.trim());
        if (lines.every((line) => /^\s*[-*•]\s/.test(line))) {
          return (
            <ul key={i} className="space-y-1.5">
              {lines.map((line, j) => (
                <li key={j} className="flex gap-2.5">
                  <span aria-hidden className="mt-[0.6em] size-1 shrink-0 rounded-full bg-gold" />
                  <span>{inline(line.replace(/^\s*[-*•]\s/, ""))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}

/** `**bold**`, and nothing else: the prompt asks for no more. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold text-charcoal">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

const CARD_KINDS = new Set(["Guest", "Table", "Block", "Job", "Task"]);

/** What in the wedding an answer names, in the order it names them. */
export function mentioned(doc: Knotwork, text: string, limit = 6): Entry[] {
  const lower = text.toLowerCase();
  const found = entries(doc)
    .filter((entry) => CARD_KINDS.has(entry.kind) && entry.name.trim().length >= 3)
    .map((entry) => ({ entry, at: wordIndex(lower, entry.name.toLowerCase()) }))
    .filter((hit) => hit.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((hit) => hit.entry);
  const seen = new Set<string>();
  return found.filter((entry) => !seen.has(entry.href) && seen.add(entry.href)).slice(0, limit);
}

function wordIndex(text: string, word: string): number {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").exec(text);
  return match ? match.index : -1;
}

export function AnswerCards({ doc, text, onGo }: { doc: Knotwork; text: string; onGo: () => void }) {
  const found = useMemo(() => mentioned(doc, text), [doc, text]);
  const tables = useMemo(() => readSeating(doc).tables, [doc]);
  if (found.length === 0) return null;

  const guests = found.filter((entry) => entry.kind === "Guest");
  const others = found.filter((entry) => entry.kind !== "Guest");

  return (
    <div className="mt-3 space-y-2">
      {guests.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {guests.map((entry, i) => (
            <Rise key={entry.href} index={i}>
              <Link
                href={entry.href}
                onClick={onGo}
                className="group flex items-center gap-2 rounded-full border border-charcoal/10 bg-white/70 py-1 pr-3 pl-1 text-sm text-charcoal shadow-[0_1px_2px_rgb(28_25_23/0.05)] transition hover:-translate-y-px hover:border-gold/60 hover:shadow-[0_4px_14px_rgb(212_175_55/0.18)]"
              >
                <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-[#f3e6bd] to-[#e2c46e] font-display text-xs text-charcoal">
                  {initials(entry.name)}
                </span>
                <span>{entry.name}</span>
                <span className="text-xs text-slate/80">{entry.detail}</span>
              </Link>
            </Rise>
          ))}
        </div>
      ) : null}
      {others.map((entry, i) => {
        const table = entry.kind === "Table" ? Object.values(tables).find((t) => t.label === entry.name) : undefined;
        return (
          <Rise key={entry.href} index={guests.length + i}>
            <Link
              href={entry.href}
              onClick={onGo}
              className="group flex items-center gap-3 rounded-2xl border border-charcoal/10 bg-white/70 p-2.5 pr-3 shadow-[0_1px_2px_rgb(28_25_23/0.05)] transition hover:-translate-y-px hover:border-gold/60 hover:shadow-[0_6px_18px_rgb(212_175_55/0.18)]"
            >
              {table ? (
                <TableGlyph seated={table.assignedGuestIds.filter(Boolean).length} capacity={table.capacity} />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-stone text-[0.65rem] tracking-wide text-slate uppercase">
                  {entry.kind}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[0.95rem] text-charcoal">{entry.name}</span>
                {entry.detail ? <span className="block truncate text-xs text-slate">{entry.detail}</span> : null}
              </span>
              <ArrowUpRight size={16} aria-hidden className="shrink-0 text-slate/60 transition group-hover:text-gold" />
            </Link>
          </Rise>
        );
      })}
    </div>
  );
}

function Rise({ index, children }: { index: number; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ delay: 0.08 * index, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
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

/** More than this and the chairs crowd: past it they are drawn smaller, to here. */
export const MOST_CHAIRS = 24;

/**
 * A table from above: a gold top, a seat for each place, filled where someone
 * sits. The last `pending` of them are gold: where Charis would put people.
 */
export function TableGlyph({
  seated,
  capacity,
  pending = 0,
  lit = -1,
  filled,
  size = "size-10",
}: {
  seated: number;
  capacity: number;
  pending?: number;
  lit?: number;
  /** Which chairs are taken, when it is not simply the first `seated`: a table with a gap. */
  filled?: readonly boolean[];
  size?: string;
}) {
  const still = useReducedMotion();
  const shown = Math.min(capacity, MOST_CHAIRS);
  const chair = shown > 12 ? 1.9 : 2.6;
  return (
    <svg viewBox="0 0 40 40" className={`${size} shrink-0`} aria-hidden>
      <circle cx="20" cy="20" r="9" fill="#f7efd6" stroke="#D4AF37" strokeWidth="1.4" />
      {Array.from({ length: shown }, (_, i) => {
        const a = (i / shown) * Math.PI * 2 - Math.PI / 2;
        const full = filled ? filled[i] === true : i < seated;
        const coming = pending > 0 && full && i >= seated - pending;
        const here = i === lit;
        return here ? (
          <g key={i}>
            <circle cx={20 + 15 * Math.cos(a)} cy={20 + 15 * Math.sin(a)} r="5.2" fill="#D4AF37" opacity="0.28" />
            <circle cx={20 + 15 * Math.cos(a)} cy={20 + 15 * Math.sin(a)} r="3.4" fill="#D4AF37" stroke="#1C1917" strokeWidth="1" />
          </g>
        ) : (
          // The chairs she would fill arrive one after another.
          <motion.circle
            key={i}
            initial={coming && !still ? { r: 0 } : false}
            animate={{ r: coming ? chair + 0.5 : chair }}
            transition={{ delay: coming ? (i - (seated - pending)) * 0.12 : 0, type: "spring", stiffness: 300, damping: 18 }}
            cx={20 + 15 * Math.cos(a)}
            cy={20 + 15 * Math.sin(a)}
            r={coming ? chair + 0.5 : chair}
            fill={coming ? "#D4AF37" : full ? "#1C1917" : "#fdfbf7"}
            stroke={full ? "none" : "#a8a29a"}
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
}
