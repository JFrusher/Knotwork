import Link from "next/link";
import { ChromeSlot } from "@/components/shell/chrome";

/** Logo, the tool's own controls and undo, and the way into the whole planner. */
export function CalculatorHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-charcoal/10 bg-parchment/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2 sm:h-[var(--shell-header-h)] sm:flex-nowrap sm:py-0">
        <Link href="/calculators" className="font-display text-xl text-charcoal">
          Knotwork
        </Link>
        <div className="flex shrink-0 grow basis-auto items-center justify-end-safe gap-1 [&_button]:whitespace-nowrap [&>*]:shrink-0">
          <ChromeSlot name="tool-actions" />
        </div>
        <div className="hidden shrink-0 items-center sm:flex">
          <ChromeSlot name="tool-undo" />
        </div>
        <Link
          href="/"
          className="inline-flex min-h-11 shrink-0 items-center rounded border border-charcoal/15 px-3 text-sm text-charcoal transition hover:border-gold"
        >
          Open the full planner
        </Link>
      </div>
    </header>
  );
}
