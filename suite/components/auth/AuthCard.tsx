import type { ReactNode } from "react";
import { EYEBROW } from "@/components/ui/eyebrow";

/** The big, full-width buttons of the sign-in and welcome cards. */
export const BIG = {
  primary:
    "flex min-h-12 w-full items-center justify-center gap-2.5 rounded-lg border border-gold bg-gold/20 px-4 py-3 text-base font-medium text-charcoal transition hover:bg-gold/30 disabled:pointer-events-none disabled:opacity-40",
  quiet:
    "flex min-h-12 w-full items-center justify-center gap-2.5 rounded-lg border border-charcoal/15 bg-parchment px-4 py-3 text-base font-medium text-charcoal transition hover:border-gold disabled:pointer-events-none disabled:opacity-40",
} as const;

export const BIG_FIELD =
  "w-full rounded-lg border border-charcoal/15 bg-parchment px-3 py-3 text-base text-charcoal placeholder:text-slate/60 focus:border-gold";

/**
 * One card in the middle of the page: the sign-in, and the welcome after it.
 * The same soft stone as the app's panels, the same gold for the way on.
 */
export function AuthCard({ eyebrow, title, lede, children }: { eyebrow: string; title: string; lede?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100dvh-var(--shell-header-h)-4rem)] items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-charcoal/10 bg-stone px-6 py-8 shadow-sm sm:px-9 sm:py-10">
        <p className={`text-slate ${EYEBROW}`}>{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl text-charcoal sm:text-4xl">{title}</h1>
        {lede ? <p className="mt-3 text-slate">{lede}</p> : null}
        <div className="mt-7">{children}</div>
      </section>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-charcoal">
      {children}
    </p>
  );
}
