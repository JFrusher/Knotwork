"use client";

import Link from "next/link";
import { useState } from "react";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { Button } from "@/components/ui/controls";
import { readCrew } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { heldFor, teamsWithCard } from "@/lib/suppliers/card";
import { useCard } from "@/lib/suppliers/useCard";
import { CardDetails } from "./CardView";

/** A couple putting a supplier's card among their own suppliers. It is a copy. */
export function AddCard({ token }: { token: string }) {
  const { card, problem } = useCard(token);
  const status = useKnotworkStore((state) => state.status);
  const doc = useKnotworkStore((state) => state.doc);
  const [done, setDone] = useState(false);

  if (!card) return <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</p>;

  const held = heldFor(readCrew(doc), card);
  const add = () => {
    const state = useKnotworkStore.getState();
    const crew = readCrew(state.doc);
    const raw = state.raw["crew"];
    state.setSlices([["crew", { ...(typeof raw === "object" && raw !== null ? raw : {}), teams: teamsWithCard(crew, card) }]], { label: `adding ${card.name}` });
    setDone(true);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <ToolUndo />
      <h1 className="font-display text-3xl break-words text-charcoal">{card.name}</h1>
      {card.work ? <p className="mt-1 text-slate">{card.work}</p> : null}
      <div className="my-4">
        <CardDetails card={card} />
      </div>
      {done ? (
        <p role="status" className="text-charcoal">
          Done.{" "}
          <Link href="/delegation" className="underline">
            See your suppliers in Delegation
          </Link>
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate">
            {held ? `You already have ${held.name}. This fills what you left empty and adds their needs to your notes.` : "This adds them to your suppliers. It changes nothing on the day or in your numbers."}
          </p>
          <Button tone="primary" disabled={status !== "ready"} onClick={add}>
            {held ? "Fill in the gaps" : "Add to my suppliers"}
          </Button>
        </>
      )}
    </div>
  );
}
