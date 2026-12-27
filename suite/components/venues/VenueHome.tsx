"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VenuePageEditor } from "@/components/library/VenuePageEditor";
import { Empty } from "@/components/ui/controls";
import type { LibraryListing } from "@/lib/library/store";

type Rooms = { status: "loading" } | { status: "ready"; rooms: LibraryListing[] } | { status: "signed-out" } | { status: "failed"; message: string };

/** A venue's own screen: its page, and the way to draw and keep the layouts on it. */
export function VenueHome() {
  const [state, setState] = useState<Rooms>({ status: "loading" });

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/library").catch(() => null);
      if (response?.status === 401) return setState({ status: "signed-out" });
      const body = (await response?.json().catch(() => null)) as { items?: LibraryListing[]; error?: string } | null | undefined;
      setState(
        response?.ok && body?.items
          ? { status: "ready", rooms: body.items.filter((item) => item.kind === "room") }
          : { status: "failed", message: body?.error ?? "Your venue page could not be loaded." },
      );
    })();
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-display text-3xl text-charcoal">Your venue</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate">
        One page for your couples. To suggest a layout, draw the room in <Link href="/seating" className="underline">Seating</Link> and keep it in your{" "}
        <Link href="/library" className="underline">library</Link>.
      </p>
      {state.status === "loading" ? (
        <p className="mt-8 text-sm text-slate">Loading…</p>
      ) : state.status === "failed" ? (
        <p className="mt-8 text-sm text-danger">{state.message}</p>
      ) : state.status === "signed-out" ? (
        <div className="mt-8">
          <Empty>
            Your venue page is kept on your account.{" "}
            <Link href={`/login?next=${encodeURIComponent("/your-venue")}`} className="underline">
              Sign in
            </Link>{" "}
            to make it.
          </Empty>
        </div>
      ) : (
        <VenuePageEditor rooms={state.rooms} />
      )}
    </div>
  );
}
