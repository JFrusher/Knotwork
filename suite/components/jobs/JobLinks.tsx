"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { X } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { readBoxes, readCrew } from "@/lib/model/slices";
import { isWebAddress, linkOptions, SLOT_FIRST, SLOT_LABELS, SLOTS, viewLinks, withLink, withoutLink, type Slot } from "@/lib/model/jobLinks";
import type { JobLinks, LinkRef } from "@/lib/model/types";

const ADD: Record<Slot, string> = { with: "thing", at: "place", nextTo: "chair or spot", also: "anything else" };
/** Enough to choose from; typing narrows the rest. */
const SHOWN = 12;
const GONE = "Deleted: remove or pick again";

/** A job's optional links, edited. */
export function JobLinksField({ links, onChange }: { links: JobLinks | undefined; onChange: (next: JobLinks) => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const [open, setOpen] = useState<Slot | null>(null);
  const view = viewLinks(doc, links);
  const adders = useRef<Partial<Record<Slot, HTMLButtonElement | null>>>({});
  /** What had focus is about to go, so it moves to the slot's own button. */
  const back = (slot: Slot) => adders.current[slot]?.focus();

  return (
    <div className="flex flex-col gap-1.5">
      {SLOTS.map((slot) => (
        <div key={slot} className="flex items-start gap-1.5">
          <span className="w-14 shrink-0 pt-1 text-xs text-slate">{SLOT_LABELS[slot]}</span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {view
            .filter((entry) => entry.slot === slot)
            .map(({ ref, found }) => {
              const name = found?.label ?? GONE;
              return (
                <span
                  key={`${ref.kind}:${ref.ref}`}
                  className={`inline-flex max-w-full items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 text-xs ${found ? "bg-stone text-charcoal" : "bg-warn-soft text-warn"}`}
                >
                  {isWebAddress(name) ? (
                    <a href={name} target="_blank" rel="noreferrer noopener" className="truncate underline">
                      {name}
                    </a>
                  ) : (
                    name
                  )}
                  <button
                    type="button"
                    aria-label={`Unlink ${name}`}
                    onClick={() => {
                      back(slot);
                      onChange(withoutLink(links!, slot, ref));
                    }}
                    className="grid size-6 shrink-0 place-items-center rounded-full hover:text-danger"
                  >
                    <X size={12} aria-hidden />
                  </button>
                </span>
              );
            })}
          <button
            ref={(node) => {
              adders.current[slot] = node;
            }}
            type="button"
            aria-expanded={open === slot}
            onClick={() => setOpen(open === slot ? null : slot)}
            className="rounded-full border border-dashed border-charcoal/30 px-2.5 py-1 text-xs text-slate hover:text-charcoal"
          >
            + {ADD[slot]}
          </button>
          {open === slot ? (
            <Picker
              slot={slot}
              onPick={(ref) => {
                back(slot);
                onChange(withLink(links, slot, ref));
                setOpen(null);
              }}
              onClose={() => {
                back(slot);
                setOpen(null);
              }}
            />
          ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function Picker({ slot, onPick, onClose }: { slot: Slot; onPick: (ref: LinkRef) => void; onClose: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const first = SLOT_FIRST[slot];
  const rank = (group: (typeof first)[number]) => (first.includes(group) ? first.indexOf(group) : first.length);
  const matches = linkOptions(doc)
    .filter((option) => `${option.group} ${option.label} ${option.detail}`.toLowerCase().includes(words))
    .sort((a, b) => rank(a.group) - rank(b.group));
  // A few of each kind, so one long list cannot hide the rest before anything is typed.
  const found = words ? matches.slice(0, SHOWN) : matches.filter((option, i) => matches.slice(0, i).filter((o) => o.group === option.group).length < 3);

  return (
    <div
      className="w-full rounded border border-charcoal/15 bg-parchment shadow-md"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <input
        autoFocus
        aria-label={`Find something for “${SLOT_LABELS[slot]}”`}
        placeholder="Type to find, or write anything"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full border-b border-charcoal/10 bg-transparent px-2 py-1.5 text-sm text-charcoal"
      />
      <ul className="max-h-64 overflow-y-auto">
        {found.map((option) => (
          <li key={`${option.ref.kind}:${option.ref.ref}`}>
            <button type="button" onClick={() => onPick(option.ref)} className="w-full px-2 py-1.5 text-left text-sm text-charcoal hover:bg-stone">
              {option.label} <span className="text-xs text-slate">{[option.group, option.detail].filter(Boolean).join(" · ")}</span>
            </button>
          </li>
        ))}
        {words ? (
          <li>
            <button type="button" onClick={() => onPick({ kind: "text", ref: query.trim() })} className="w-full px-2 py-1.5 text-left text-sm text-charcoal hover:bg-stone">
              Use “{query.trim()}” as written
            </button>
          </li>
        ) : found.length === 0 ? (
          <li className="px-2 py-1.5 text-sm text-slate">Nothing to pick yet. Type it instead.</li>
        ) : null}
      </ul>
    </div>
  );
}

/** A job's links, read only, for a row. */
export function JobLinksLine({ links }: { links: JobLinks | undefined }) {
  const doc = useKnotworkStore((s) => s.doc);
  const view = viewLinks(doc, links);
  if (view.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {view.map(({ slot, ref, found }) => (
        <span key={`${slot}-${ref.kind}:${ref.ref}`} className={`max-w-full truncate rounded-full px-2.5 py-0.5 text-xs ${found ? "bg-stone text-charcoal" : "bg-warn-soft text-warn"}`}>
          {SLOT_LABELS[slot]} {found?.label ?? "something deleted"}
        </span>
      ))}
    </span>
  );
}

/** The jobs that point at a box or a table, for its own page to list. Nothing when none do. */
export function JobsHere({ kind, id }: { kind: "box" | "table"; id: string }) {
  const doc = useKnotworkStore((s) => s.doc);
  const itemIds = new Set(kind === "box" ? readBoxes(doc).boxes.find((box) => box.id === id)?.items.map((entry) => entry.id) : []);
  const jobs = readCrew(doc).jobs.filter((job) =>
    viewLinks(doc, job.links).some(({ ref, found }) =>
      // A table's jobs include those at one of its chairs.
      kind === "table" ? found?.spot?.tableId === id : (ref.kind === "box" && ref.ref === id) || (ref.kind === "item" && itemIds.has(ref.ref)),
    ),
  );
  if (jobs.length === 0) return null;
  return (
    <div className="text-sm">
      <p className="text-xs text-slate">{kind === "box" ? "Jobs with this box" : "Jobs here"}</p>
      <ul>
        {jobs.map((job) => (
          <li key={job.id}>
            <Link href={job.blockId === null ? "/checklist" : "/delegation"} className="underline underline-offset-2">
              {job.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
