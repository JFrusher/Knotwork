"use client";

import Link from "next/link";
import { useState } from "react";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { Button } from "@/components/ui/controls";
import { changesFor } from "@/lib/library/items";
import { hiddenToolIds, withTool } from "@/lib/model/toolbox";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useMyWedding } from "./UseVenue";
import { useVenuePage } from "./useVenuePage";

/**
 * A couple taking a venue's table setup as their own copy. `offered` is the
 * Tables switch: it adds the tool for someone it is open to and does not yet have.
 */
export function UseVenueSetup({ token, index, name, offered }: { token: string; index: number; name: string; offered: boolean }) {
  const { page, problem } = useVenuePage(token);
  const { waiting, unreachable } = useMyWedding();
  const doc = useKnotworkStore((state) => state.doc);
  const weddingId = useKnotworkStore((state) => state.weddingId);
  const [done, setDone] = useState(false);

  if (!page) return <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</p>;
  // The name too: a venue that removes a setup moves the ones after it up a place.
  const setup = page.setups?.[index]?.name === name ? page.setups[index] : undefined;
  if (!setup) {
    return (
      <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">
        That table setup is no longer there.{" "}
        <Link href={`/venue/${token}`} className="underline">
          See what {page.name} has now
        </Link>
      </p>
    );
  }
  const hidden = hiddenToolIds(doc).has("tables");

  const apply = () => {
    const state = useKnotworkStore.getState();
    const from = { token, venue: page.name, name: setup.name, taken: JSON.stringify(setup) };
    const added = changesFor("tables", { setups: [{ ...setup, from }] }, state.raw);
    state.setSlices(hidden ? [...added, ["tools", withTool(state.raw, "tables", true)]] : added, { label: `using ${page.name}’s table setup` });
    setDone(true);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <ToolUndo />
      <h1 className="font-display text-3xl text-charcoal">
        “{setup.name}” from {page.name}
      </h1>
      <p className="mb-4 mt-2 text-sm text-slate">
        {waiting
          ? "Opening your wedding…"
          : unreachable
            ? "Your wedding could not be opened just now. Check your connection, then reload this page."
            : hidden && !offered
              ? "Table setups are not open to your account yet."
              : "You get your own copy in Tables, to change as you like. Nothing you already have is replaced."}
        {/* The switch knows people by email, so nobody signed out is on it. */}
        {!waiting && hidden && !offered && weddingId === null ? (
          <>
            {" "}
            <Link href={`/login?next=${encodeURIComponent(`/venue/${token}`)}`} className="underline">
              Sign in
            </Link>
          </>
        ) : null}
      </p>
      {done ? (
        <p role="status" className="text-charcoal">
          Done.{" "}
          <Link href="/tables" className="underline">
            Open Tables
          </Link>
        </p>
      ) : (
        <Button tone="primary" disabled={waiting || unreachable || (hidden && !offered)} onClick={apply}>
          Use this setup
        </Button>
      )}
    </div>
  );
}
