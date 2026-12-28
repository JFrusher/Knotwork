"use client";

import Link from "next/link";
import { useEffect } from "react";
import { CONTROLLER } from "@/lib/legal";
import { countPartner } from "@/lib/partners/count";
import type { SupplierCard } from "@/lib/suppliers/card";
import { useCard } from "@/lib/suppliers/useCard";

export function CardDetails({ card }: { card: SupplierCard }) {
  return (
    <dl className="divide-y divide-charcoal/10 text-charcoal">
      {[
        ["Phone", card.phone ? <a href={`tel:${card.phone}`} className="underline">{card.phone}</a> : null],
        ["Email", card.email ? <a href={`mailto:${card.email}`} className="underline break-all">{card.email}</a> : null],
        ["Website", card.website ? <a href={card.website} rel="noopener noreferrer nofollow ugc" target="_blank" className="underline break-all">{card.website}</a> : null],
        ["Needs on the day", card.needs ? <span className="whitespace-pre-line">{card.needs}</span> : null],
      ].map(([label, value]) =>
        value ? (
          <div key={label as string} className="grid gap-1 py-2">
            <dt className="text-sm text-slate">{label}</dt>
            <dd>{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

/** The page a supplier's card link opens. */
export function CardView({ token }: { token: string }) {
  const { card, problem } = useCard(token);
  const open = card !== null;
  useEffect(() => {
    if (open) countPartner(`/api/suppliers/card/${token}`, false);
  }, [open, token]);
  if (!card) return <main className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</main>;

  return (
    <main className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
      <header className="mb-6 rounded-lg bg-[#5e2a44] px-6 py-8 text-center">
        <h1 className="font-display text-3xl break-words text-white">{card.name}</h1>
        {card.work ? <p className="mt-1 text-white">{card.work}</p> : null}
      </header>
      <CardDetails card={card} />
      <p className="mt-6">
        <Link href={`/supplier/card/${token}/add`} className="underline">
          Add them to my wedding
        </Link>
      </p>
      <p className="mt-8 text-xs text-slate">
        The supplier wrote this card, and Knotwork has not checked it.{" "}
        <a href={`mailto:${CONTROLLER.email}?subject=${encodeURIComponent(`Report a supplier card ${token}`)}`} className="underline">
          Report this card
        </a>
      </p>
    </main>
  );
}
