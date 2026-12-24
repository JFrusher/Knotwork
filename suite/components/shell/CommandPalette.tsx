"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { create } from "zustand";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { entries, search, type Entry } from "@/lib/palette/search";
import { Dialog } from "@/components/ui/Dialog";
import { useCharis } from "@/components/charis/useCharis";
import { CharisMark } from "@/components/charis/CharisMark";
import { pageName } from "@/components/charis/suggestions";
import { usePathname } from "next/navigation";

/** Whether the palette is open: from its header button, or Ctrl/⌘ K anywhere. */
export const usePalette = create<{ open: boolean; fullLoad: boolean; show: () => void; hide: () => void }>()((set) => ({
  open: false,
  /** Set by a page with unsaved work: leaving by a full load is what makes the browser ask. */
  fullLoad: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));

/**
 * Go to anything by name: a page, a guest, a table, a block of the day, a job
 * or a task. A combobox over a list of what matches, worked from the keyboard
 * — arrows to move, Enter to go — or with a pointer.
 */
export function CommandPalette() {
  const open = usePalette((s) => s.open);
  const hide = usePalette((s) => s.hide);
  return (
    <Dialog open={open} onClose={hide} labelledBy="palette-title" width="max-w-xl">
      <Finder onGo={hide} />
    </Dialog>
  );
}

function Finder({ onGo }: { onGo: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const router = useRouter();
  const all = useMemo(() => entries(doc), [doc]);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const found = useMemo(() => search(all, query), [all, query]);
  // A question rather than a name: offered first, so search and Charis are one box.
  // Not while she is answering: she takes one question at a time, and this one would be lost.
  const charis = useCharis((s) => s.available && s.status === "idle") && query.trim() !== "";
  const raw = useKnotworkStore((s) => s.raw);
  const pathname = usePathname();
  const options: Array<Entry | "ask"> = charis ? ["ask", ...found] : found;

  const go = (entry: Entry | "ask" | undefined) => {
    if (!entry) return;
    onGo();
    if (entry === "ask") void useCharis.getState().ask(query, doc, raw, pageName(pathname));
    else if (usePalette.getState().fullLoad) window.location.assign(entry.href);
    else router.push(entry.href);
  };

  return (
    <div className="p-4">
      <h2 id="palette-title" className="sr-only">
        Find anything
      </h2>
      <input
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls="palette-results"
        aria-activedescendant={options[active] ? `palette-${active}` : undefined}
        aria-label="Find a guest, table, block, job or page"
        autoFocus
        value={query}
        placeholder="A guest, a table, a block of the day, a job…"
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => Math.min(index + 1, options.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter") {
            event.preventDefault();
            go(options[active]);
          }
        }}
        className="w-full rounded border border-charcoal/15 bg-parchment px-3 py-2 text-base text-charcoal focus:border-gold"
      />
      {options.length === 0 ? (
        <p className="px-1 pt-4 text-sm text-slate">Nothing in the wedding is called that.</p>
      ) : (
        <ul id="palette-results" role="listbox" aria-label="Found" className="mt-3 max-h-96 overflow-y-auto">
          {charis ? (
            <li
              id="palette-0"
              role="option"
              aria-selected={active === 0}
              onMouseEnter={() => setActive(0)}
              onClick={() => go("ask")}
              className={`flex cursor-pointer items-center gap-3 rounded px-3 py-2 ${active === 0 ? "bg-stone" : ""}`}
            >
              <CharisMark size={20} />
              <span className="min-w-0 flex-1 truncate text-sm text-charcoal">
                Ask Charis: <span className="text-slate">“{query.trim()}”</span>
              </span>
              <span className="shrink-0 text-xs text-slate">⌘J</span>
            </li>
          ) : null}
          {found.map((entry, i) => {
            const index = charis ? i + 1 : i;
            return (
            <li
              key={`${entry.kind}-${entry.href}-${entry.name}`}
              id={`palette-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onClick={() => go(entry)}
              className={`flex cursor-pointer items-baseline gap-3 rounded px-3 py-2 ${index === active ? "bg-stone" : ""}`}
            >
              <span className="w-12 shrink-0 text-xs text-slate">{entry.kind}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-charcoal">{entry.name}</span>
              {entry.detail ? <span className="shrink-0 text-xs text-slate">{entry.detail}</span> : null}
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
