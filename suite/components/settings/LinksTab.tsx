"use client";

import Link from "next/link";
import { browserClient } from "@/lib/accounts/browserClient";
import { useHelperLinks } from "@/lib/helpers/links";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useGuestLink } from "@/lib/share/guestLink";
import { useSiteLink } from "@/lib/site/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { GuestLinkPanel } from "@/components/shell/GuestLinkPanel";
import { NoSignUp } from "@/components/shell/NoSignUp";

/** How one kind of link stands. Undefined count: not read yet. */
interface Row {
  name: string;
  who: string;
  count: number | undefined;
  /** What "on" reads as, given how many are out. */
  on: (count: number) => string;
  problem: string | null;
  href: string;
  where: string;
}

const each = (n: number, one: string) => `On for ${n} ${n === 1 ? one : `${one}s`}`;
const single = (link: object | null | undefined) => (link === undefined ? undefined : link === null ? 0 : 1);

/**
 * Every private link in one place: who each is for, and whether it is on.
 * The seat finder has no page of its own, so it is made here; the list only reads.
 */
export function LinksTab() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const seat = useGuestLink();
  const rsvp = useRsvpLinks();
  const site = useSiteLink();
  const helpers = useHelperLinks();
  const suppliers = useSupplierLinks();

  if (!browserClient()) return <p className="text-sm text-slate">This copy of Knotwork has no accounts, so it has no private links.</p>;

  const rows: Row[] = [
    {
      name: "Seat finder",
      who: "For your guests: they look up their own table and seat.",
      count: single(seat.link),
      on: () => "On",
      problem: seat.problem,
      href: "/settings?tab=links#guest-link",
      where: "Further down",
    },
    {
      name: "Reply links",
      who: "For your guests: they say whether they are coming.",
      count: rsvp.links?.length,
      on: (n) => (n === 1 ? "On" : `On: ${n} links`),
      problem: rsvp.problem,
      href: "/guests",
      where: "Guests",
    },
    {
      name: "Wedding website",
      who: "For your guests: the day, the place and your reply form.",
      count: single(site.link),
      on: () => "On",
      problem: site.problem,
      href: "/website",
      where: "Website",
    },
    {
      name: "Helper links",
      who: "For each helper: their own jobs and the running order.",
      count: helpers.links?.length,
      on: (n) => each(n, "helper"),
      problem: helpers.problem,
      href: "/delegation",
      where: "Delegation",
    },
    {
      name: "Supplier links",
      who: "For each supplier: when to arrive and what they are doing.",
      count: suppliers.links?.length,
      on: (n) => each(n, "supplier"),
      problem: suppliers.problem,
      href: "/delegation",
      where: "Delegation",
    },
  ];

  return (
    <div>
      <p className="text-sm text-slate">
        Anyone holding one of these links can open it, without signing in. The seat finder is made on this page, and each of the others on its own.
      </p>
      {weddingId === null ? <NoSignUp className="mt-3 text-sm text-slate" to="make any of these links" /> : null}
      <ul className="mt-4 divide-y divide-charcoal/10">
        {rows.map((row) => (
          <li key={row.name} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <h3 className="text-charcoal">{row.name}</h3>
              <p className="text-sm text-slate">{row.who}</p>
            </div>
            {weddingId !== null && row.count === undefined && row.problem ? (
              <p role="alert" className="text-sm text-danger">Could not check: {row.problem}</p>
            ) : (
              <p className={`text-sm ${row.count ? "font-medium text-charcoal" : "text-slate"}`}>
                {weddingId === null || row.count === 0 ? "Off" : row.count === undefined ? "Checking…" : row.on(row.count)}
              </p>
            )}
            <Link href={row.href} className="inline-flex min-h-11 items-center text-sm text-charcoal underline underline-offset-4">
              {row.where}
              <span className="sr-only">, for {row.name.toLowerCase()}</span>
            </Link>
          </li>
        ))}
      </ul>
      {weddingId === null ? null : (
        <div className="mt-8">
          <GuestLinkPanel />
        </div>
      )}
    </div>
  );
}
