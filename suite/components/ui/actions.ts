/**
 * The two button looks for a page's way in: the gold one for the main step, the quiet one beside it.
 * Kept out of `controls.tsx` because that module is client-only and server pages use these too.
 */
export const PRIMARY_ACTION =
  "inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded border border-gold bg-gold/20 px-5 py-2.5 font-medium text-charcoal transition hover:bg-gold/30 disabled:opacity-50";
export const QUIET_ACTION =
  "inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded border border-charcoal/15 px-5 py-2.5 text-charcoal transition hover:border-gold";
