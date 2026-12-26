"use client";

import { Printer } from "lucide-react";
import { qrPath } from "@/apps/stationery/core/template/qr";
import { Button } from "@/components/ui/controls";
import { useVenuePage } from "./useVenuePage";

/** A card a venue prints and hands over on a show-round: its name, and a code that opens its page. */
export function ShowRoundCard({ token, url }: { token: string; url: string }) {
  const { page, problem } = useVenuePage(token);
  if (!page) return <main className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</main>;
  const { pathD, view } = qrPath(url);

  return (
    <main className="guest mx-auto max-w-xl px-4 py-10 print:m-0 print:p-0">
      {/* One A6 sheet, edge to edge, with the band printed rather than dropped to save ink. */}
      <style>{"@media print { @page { size: A6; margin: 0 } body { -webkit-print-color-adjust: exact; print-color-adjust: exact } }"}</style>
      <div className="mb-6 flex flex-col items-center gap-2 text-center text-sm text-slate print:hidden">
        <Button tone="primary" icon={Printer} onClick={() => window.print()}>
          Print the card
        </Button>
        <p>It prints at A6, a postcard size. Choose A6 paper, or cut it out of a bigger sheet.</p>
      </div>
      <article className="mx-auto flex h-[148mm] w-[105mm] max-w-full flex-col overflow-hidden rounded-lg border border-charcoal/15 bg-parchment text-center print:rounded-none print:border-0">
        <header className="bg-[#1f315c] px-6 py-8 text-white">
          <h1 className="font-display text-3xl break-words text-white">{page.name}</h1>
          <p className="mt-2 text-sm">Plan your tables in our room</p>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6">
          <svg role="img" aria-label="QR code for this venue's page" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="size-44 rounded bg-white">
            <path d={pathD} fill="#000" />
          </svg>
          <p className="text-sm text-charcoal">Scan to see our tables and layouts, then plan who sits where. Free.</p>
          <p className="text-[10px] break-all text-slate">{url}</p>
        </div>
        <footer className="border-t border-gold mx-6 py-3 text-xs text-slate">Made with Knotwork</footer>
      </article>
    </main>
  );
}
