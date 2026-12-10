"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useCharis, type Turn } from "./useCharis";
import { pageName } from "./suggestions";

/**
 * Anything else about the seating, in the couple's own words. Charis turns it into
 * weighted rules and shows them as a card to confirm; nothing is saved before that.
 */
export function WishesBox({ reply }: { reply: (turn: Turn, live: boolean) => ReactNode }) {
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const pathname = usePathname();
  const status = useCharis((s) => s.status);
  const turns = useCharis((s) => s.turns);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState(false);
  const last = turns.at(-1);
  const busy = status === "thinking" || status === "streaming";

  const send = () => {
    if (!text.trim() || busy) return;
    setAsked(true);
    void useCharis.getState().ask(text, doc, raw, pageName(pathname), { skill: "wishes" });
    setText("");
  };

  return (
    <div className="mt-4 rounded-2xl border border-gold/25 bg-white/60 px-4 py-3 text-sm text-charcoal">
      <label htmlFor="seating-wishes" className="flex items-center gap-1.5 font-medium">
        <Sparkles size={14} className="text-gold" aria-hidden /> Anything else I should know?
      </label>
      <p className="mt-1 text-xs text-slate">Say it however you like, for example “Both our families on tables 1 to 3, and keep my parents far from his dad”. I turn it into rules and show them to you first.</p>
      <textarea
        id="seating-wishes"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
        }}
        rows={3}
        className="mt-2 w-full resize-y rounded-lg border border-charcoal/15 bg-white px-2 py-1.5 text-sm text-charcoal"
      />
      <button type="button" onClick={send} disabled={!text.trim() || busy} className="mt-2 rounded-full bg-charcoal px-4 py-1.5 text-xs text-parchment transition hover:bg-slate disabled:opacity-50">
        {busy ? "Reading your wishes…" : "Turn into rules"}
      </button>
      {asked && last?.role === "assistant" ? <div className="mt-3 border-t border-charcoal/10 pt-3">{reply(last, busy)}</div> : null}
    </div>
  );
}
