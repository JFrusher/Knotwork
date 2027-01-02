"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Snowflake } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useWeddings } from "@/lib/store/weddings";
import type { WeddingListing } from "@/lib/accounts/handlers";

function weddingLabel(wedding: WeddingListing): string {
  return `${wedding.names || "A wedding with no names yet"}${wedding.role !== "partner" ? " · client" : ""}`;
}

const item =
  "flex items-center gap-2 rounded px-2.5 py-1.5 text-sm text-slate transition hover:bg-stone hover:text-charcoal aria-[current]:bg-stone aria-[current]:text-charcoal";

/**
 * The wedding's name, at the head of every page: a link to its Overview. An
 * account that is not simply one of a couple — a planner, or a venue with no
 * wedding — gets its own places from a button beside it.
 *
 * The name takes the wordmark's place. It is the one thing on every screen
 * that says which wedding this is, which matters most to somebody with a
 * dozen of them, and it is set in the display face the design keeps for it.
 *
 * Another wedding opens by a full load of `/open/<id>`, never a change in
 * place: see that page for why. So those are plain links, not `Link`s.
 */
export function WeddingMenu() {
  const title = useKnotworkStore((s) => s.doc.event.coupleNames) || "Knotwork";
  const current = useKnotworkStore((s) => s.weddingId);
  const weddings = useWeddings((s) => s.weddings);
  const pathname = usePathname();
  // Signed in with no wedding is a venue, or a planner with only enquiries: this is their way back.
  const planning = weddings !== null && (weddings.length !== 1 || weddings[0]!.role !== "partner");

  return (
    <div className="flex shrink-0 items-center">
      <Link
        href="/"
        aria-label={`${title}, Overview`}
        title="Overview"
        aria-current={pathname === "/" ? "page" : undefined}
        className="relative flex max-w-48 items-center font-display text-xl text-charcoal pointer-coarse:min-h-11"
      >
        {/* In the header's margin: winter turns on after the page is drawn, and must not push the tabs along. */}
        <Snowflake size={15} aria-hidden className="absolute -left-4 hidden text-gold [[data-season=winter]_&]:block" />
        <span className="truncate">{title}</span>
      </Link>

      {planning ? (
        <Popover
          align="screen"
          label={
            <>
              <span className="sr-only">Your weddings</span>
              <ChevronDown size={15} aria-hidden />
            </>
          }
          buttonClassName="flex shrink-0 items-center rounded px-1.5 py-1.5 text-slate transition hover:bg-stone/60 hover:text-charcoal pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center"
        >
          <nav aria-label="Your weddings">
            <ul>
              {weddings.map((wedding) => (
                <li key={wedding.weddingId}>
                  <a
                    href={`/open/${wedding.weddingId}`}
                    aria-current={wedding.weddingId === current ? "true" : undefined}
                    className={item}
                  >
                    <span className="truncate">{weddingLabel(wedding)}</span>
                  </a>
                </li>
              ))}
              <li>
                <Link href="/weddings" className={item}>
                  All weddings
                </Link>
              </li>
              <li>
                <Link href="/library" aria-current={pathname === "/library" ? "page" : undefined} className={item}>
                  Library
                </Link>
              </li>
              <li>
                <Link href="/your-venue" aria-current={pathname === "/your-venue" ? "page" : undefined} className={item}>
                  Your venue
                </Link>
              </li>
              <li>
                <Link href="/booked" aria-current={pathname === "/booked" ? "page" : undefined} className={item}>
                  Your bookings
                </Link>
              </li>
            </ul>
          </nav>
        </Popover>
      ) : null}
    </div>
  );
}
