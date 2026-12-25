"use client";

import { useEffect, useState, type FormEvent } from "react";
import { TextArea, TextField } from "@/components/ui/controls";
import type { Brand } from "@/lib/brand/brand";
import type { Enquiry, Page } from "@/lib/planner/page";

interface Shown {
  brand: Brand;
  page: Page;
  photos: Array<{ image: string; alt: string }>;
}

const EMPTY: Enquiry = { names: "", date: "", venue: "", contact: "", message: "" };

/** A planner's public page: photos, offers, reviews, and the enquiry form. */
export function PublicPlannerPage({ slug }: { slug: string }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [enquiry, setEnquiry] = useState(EMPTY);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    void (async () => {
      const response = await fetch(`/api/p/${slug}`);
      const body = (await response.json().catch(() => null)) as (Shown & { error?: string }) | null;
      if (!response.ok || !body?.page) return setProblem(body?.error ?? "The page could not be loaded.");
      setShown(body);
    })().catch(() => setProblem("The page could not be loaded."));
  }, [slug]);

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    const response = await fetch(`/api/p/${slug}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(enquiry) }).catch(() => null);
    if (response?.ok) setSent(true);
    else setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not sent. Check your connection and try again.");
    setBusy(false);
  }

  const set = (key: keyof Enquiry) => (value: string) => setEnquiry((was) => ({ ...was, [key]: value }));

  if (!shown) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="font-display text-2xl text-charcoal">Wedding planner</h1>
        {problem ? <p role="alert" className="mt-3 text-sm text-danger">{problem}</p> : <p className="mt-3 text-sm">Loading…</p>}
      </main>
    );
  }
  const { brand, page, photos } = shown;
  return (
    <main className="mx-auto max-w-2xl space-y-8 p-6 text-charcoal">
      <header>
        {/* A data: address, which next/image cannot shrink. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {brand.logo ? <img src={brand.logo} alt="" className="mb-2 h-16" /> : null}
        <h1 className="font-display text-3xl">{brand.name}</h1>
        <p className="mt-3 whitespace-pre-line">{page.about}</p>
      </header>
      {photos.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {photos.map((photo) => (
            <li key={photo.image}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.image} alt={photo.alt} className="w-full rounded" />
            </li>
          ))}
        </ul>
      ) : null}
      {page.offers.length > 0 ? (
        <section aria-labelledby="offers">
          <h2 id="offers" className="font-display text-xl">What I offer</h2>
          <ul className="mt-2 divide-y divide-charcoal/10">
            {page.offers.map((offer, at) => (
              <li key={at} className="flex justify-between gap-4 py-2">
                <span>{offer.title}</span>
                <span>{offer.price}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {page.reviews.length > 0 ? (
        <section aria-labelledby="reviews">
          <h2 id="reviews" className="font-display text-xl">What couples said</h2>
          {page.reviews.map((review, at) => (
            <figure key={at} className="mt-3">
              <blockquote>“{review.quote}”</blockquote>
              <figcaption className="text-sm text-slate">{review.who}</figcaption>
            </figure>
          ))}
        </section>
      ) : null}
      <section aria-labelledby="enquire">
        <h2 id="enquire" className="font-display text-xl">Ask about your date</h2>
        {sent ? (
          <p role="status" className="mt-2">Sent. {brand.name} will be in touch.</p>
        ) : (
          <form onSubmit={(event) => void send(event)} className="mt-2 space-y-3">
            <TextField label="Your names" autoComplete="name" value={enquiry.names} onChange={set("names")} />
            <TextField label="Your date" type="date" value={enquiry.date} onChange={set("date")} />
            <TextField label="Venue or area" value={enquiry.venue} onChange={set("venue")} />
            <TextField label="Email or phone" value={enquiry.contact} onChange={set("contact")} />
            <TextArea label="Anything else" value={enquiry.message} onChange={set("message")} />
            <p className="text-sm text-slate">What you type here goes to {brand.name} and is kept until they remove it.</p>
            <button type="submit" disabled={busy || !enquiry.names.trim() || !enquiry.contact.trim()} className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm disabled:opacity-40">
              Send my enquiry
            </button>
          </form>
        )}
        {problem ? <p role="alert" className="mt-2 text-sm text-danger">{problem}</p> : null}
      </section>
      {brand.contact ? <p className="text-sm text-slate">{brand.contact}</p> : null}
    </main>
  );
}
