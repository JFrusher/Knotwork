"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

/** The frame every card she shows is drawn in. */

/** In the Binder a card opens nothing: the day is no time to be sent off to the planner. */
export const StayHere = createContext(false);

export function Go({ href, onGo, className, children }: { href: string; onGo: () => void; className: string; children: ReactNode }) {
  return useContext(StayHere) ? (
    <div className={className}>{children}</div>
  ) : (
    <Link href={href} onClick={onGo} className={className}>
      {children}
    </Link>
  );
}

export function Card({ href, title, detail, onGo, children }: { href: string; title: string; detail: string; onGo: () => void; children: ReactNode }) {
  const stay = useContext(StayHere);
  return (
    <div className="rounded-[1.35rem] border border-charcoal/10 bg-white/75 p-3.5 shadow-[0_1px_2px_rgb(28_25_23/0.05)]">
      <Go href={href} onGo={onGo} className="group flex items-baseline gap-2">
        <span className="font-display text-[1.05rem] text-charcoal">{title}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-slate">{detail}</span>
        {stay ? null : <ArrowUpRight size={15} aria-label="Open" className="shrink-0 self-center text-slate/60 transition group-hover:text-gold" />}
      </Go>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}

export function Action({ href, label, icon, text }: { href: string; label: string; icon: ReactNode; text: string }) {
  // Where she stays on one screen (the Binder), a call still works; a way to another page does not.
  if (useContext(StayHere) && href.startsWith("/")) return null;
  return (
    <a href={href} aria-label={label} className="flex min-h-11 items-center gap-1.5 rounded-full border border-charcoal/15 bg-parchment px-4 text-sm text-charcoal transition hover:border-gold">
      {icon}
      {text}
    </a>
  );
}
