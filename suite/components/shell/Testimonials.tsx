import type { Testimonial } from "@/lib/testimonials";

/** Nothing at all until there is a real quote to show: an empty box is worse than none. */
export function Testimonials({ quotes }: { quotes: readonly Testimonial[] }) {
  if (quotes.length === 0) return null;
  return (
    <section aria-labelledby="couples-heading" className="mt-14">
      <h2 id="couples-heading" className="font-display text-2xl text-charcoal sm:text-3xl">
        From couples using it
      </h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quotes.map((q) => (
          <li key={q.name} className="rounded-lg border border-charcoal/10 bg-parchment p-4">
            <blockquote className="text-slate">&ldquo;{q.quote}&rdquo;</blockquote>
            <p className="mt-2 text-sm text-charcoal">{q.name}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
