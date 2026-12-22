"use client";

import Link from "next/link";
import { paletteOf } from "@/lib/style/style";
import type { StyleOffer } from "@/lib/assistant/style";

/** The styles in an answer of hers. They are tried on, and kept, in one place: Stationery's Designs window. */
export function StyleOffers({ offers, onGo }: { offers: StyleOffer[]; onGo: () => void }) {
  return (
    <div className="mt-3 rounded-2xl border border-gold/40 bg-white/70 p-3.5">
      <ul className="space-y-3">
        {offers.map(({ style, title, why }) => {
          const { ground, line, accent } = paletteOf(style);
          return (
            <li key={title} className="flex items-start gap-3">
              <span aria-hidden className="mt-1 flex h-8 w-14 shrink-0 overflow-hidden rounded border border-charcoal/15">
                {[ground, line, accent].map((colour, i) => (
                  <span key={i} className="flex-1" style={{ background: colour }} />
                ))}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-charcoal">{title}</span>
                <span className="block text-sm text-slate">{why}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {/* Stationery needs a wide screen. */}
      <Link href="/stationery?designs=style" onClick={onGo} className="mt-3 hidden w-fit rounded-full bg-charcoal px-4 py-2 text-sm text-parchment transition hover:bg-slate lg:block">
        Try {offers.length === 1 ? "it" : "them"} on your cards
      </Link>
      <p className="mt-3 text-sm text-slate lg:hidden">Open Stationery on a laptop or tablet to try {offers.length === 1 ? "it" : "them"} on your cards.</p>
    </div>
  );
}
