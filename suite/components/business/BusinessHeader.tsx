import Link from "next/link";

/** The business side's own bar: none of the couple's tools are on it. */
export function BusinessHeader() {
  return (
    <header className="flex h-[var(--shell-header-h)] items-center justify-between gap-4 border-b border-charcoal/10 bg-stone px-4 print:hidden">
      <Link href="/business" className="font-display text-xl text-charcoal">
        Knotwork <span className="text-slate">Business</span>
      </Link>
      {/* shortcut: signing out is on the couple-side account page, until the business screens have their own. */}
      <Link href="/settings?tab=account" className="text-sm text-slate underline hover:text-charcoal">
        Account
      </Link>
    </header>
  );
}
