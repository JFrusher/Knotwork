"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useSeating } from "@/lib/model/useSuite";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { addSetup } from "@/lib/tables/actions";
import { inOurColours } from "@/lib/tables/colours";
import { inCentimetres } from "./venueSheet";
import { WholeTable } from "./TableDrawing";

const HOW = ["Design one place.", "It is laid at every chair.", "Your venue gets it all in one document."];

/** A table that lays itself, their own first one if they have any, to show in a few seconds what the tool does. */
export function LayItself() {
  const seating = useSeating();
  const [setup] = useState(() => addSetup({ setups: [] }, "formal").slice.setups[0]!);
  const style = useKnotworkStore((state) => state.doc.style);
  const [go, setGo] = useState(0);
  const first = Object.values(seating.tables).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))[0];
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-56 w-full shrink-0 sm:w-56">
        {/* A new key draws it again from the bare cloth. */}
        <WholeTable key={go} table={inCentimetres(first ?? { type: "round", capacity: 8 }, seating.settings.pixelsPerUnit)} setup={inOurColours(setup, style)} laying />
      </div>
      <div>
        <ol className="space-y-2 text-sm text-charcoal">
          {HOW.map((step, i) => (
            <li key={step} className="flex items-baseline gap-2">
              <span aria-hidden className="font-serif text-lg text-slate">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => setGo(go + 1)}
          className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded text-xs text-slate hover:text-charcoal motion-reduce:hidden"
        >
          <RotateCcw size={14} aria-hidden /> Play again
        </button>
      </div>
    </div>
  );
}
