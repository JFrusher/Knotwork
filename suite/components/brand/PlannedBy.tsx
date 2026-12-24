import type { Brand } from "@/lib/brand/brand";

/** Who is running the day, in the planner's own name, logo and colour. */
export function PlannedBy({ brand }: { brand: Brand }) {
  return (
    <aside aria-label="Planned by" className="mb-6 flex items-center gap-3 border-t-4 pt-3" style={{ borderColor: brand.colour }}>
      {/* A data URL of at most 240px: nothing for the image optimiser to do. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {brand.logo ? <img src={brand.logo} alt="" className="h-12 w-12 object-contain" /> : null}
      <p className="min-w-0 text-sm text-slate">
        Planned by
        <span className="block font-display text-lg text-charcoal">{brand.name}</span>
        <span className="block break-words">{[brand.contact, brand.website].filter(Boolean).join(" · ")}</span>
      </p>
    </aside>
  );
}
