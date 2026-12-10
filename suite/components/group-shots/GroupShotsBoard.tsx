"use client";

import { useState } from "react";
import { Copy, Sparkles, Wand2 } from "lucide-react";
import { Button, Empty, Segmented } from "@/components/ui/controls";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { useRevealOnPhone } from "@/components/shell/LandscapeGate";
import { useCast, useEvent, useGuests, useSeating, useShots, useStatus, useWriters } from "@/lib/model/useSuite";
import { propose } from "@/lib/group-shots/propose";
import { shotListText } from "@/lib/group-shots/text";
import { CastPanel } from "./CastPanel";
import { PrintPanel } from "./PrintPanel";
import { ShotInspector } from "./ShotInspector";
import { ShotList } from "./ShotList";

type Tab = "shot" | "cast" | "print";

export function GroupShotsBoard() {
  const status = useStatus();
  const event = useEvent();
  const guests = useGuests();
  const seating = useSeating();
  const shots = useShots();
  const cast = useCast();
  const { setShots, setCast } = useWriters();

  // Group shots has no store of its own — its edits land on the suite-wide undo
  // stack, so that is the one the header's undo has to drive.

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("shot");
  const [notice, setNotice] = useState<string | null>(null);
  const [manualText, setManualText] = useState<string | null>(null);
  const inspector = useRevealOnPhone<HTMLDivElement>(selectedId);

  if (status !== "ready") return null;

  const undo = (
    <ToolUndo />
  );

  // With no guests and no shots there is nothing to show; a list made before the guests came in is shown, waiting for its people.
  if (Object.keys(guests).length === 0 && shots.sections.every((section) => section.shots.length === 0)) {
    return (
      <>
        {undo}
        <div className="flex h-[calc(100dvh-var(--shell-header-h))] items-center justify-center">
          <Empty>Nothing to photograph yet. Add a guest list on the Seating tool first.</Empty>
        </div>
      </>
    );
  }

  const selectedShot = shots.sections.flatMap((section) => section.shots).find((shot) => shot.id === selectedId);

  const copy = async () => {
    const text = shotListText(shots, guests, seating, cast, event);
    try {
      await navigator.clipboard.writeText(text);
      setManualText(null);
      setNotice("Copied — paste the list into a group chat.");
    } catch {
      setManualText(text);
      setNotice("This browser would not copy. Select and copy the list below.");
    }
  };

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-var(--shell-header-h))] lg:flex-row">
      {undo}
      <div className="flex flex-col border-b border-charcoal/10 lg:w-96 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div data-tour="groupshots.seed" className="flex gap-2 border-b border-charcoal/10 p-3">
          <Button icon={Copy} onClick={() => void copy()}>
            Copy as text
          </Button>
          <Button icon={Wand2} onClick={() => setShots({ ...shots, sections: propose(shots.sections, guests, seating, "template", event) })}>
            Seed the classic list
          </Button>
          <Button icon={Sparkles} onClick={() => setShots({ ...shots, sections: propose(shots.sections, guests, seating, "generate", event) })}>
            + families and groups
          </Button>
        </div>
        {notice && (
          <p role="status" className="border-b border-charcoal/10 px-3 py-2 text-xs text-slate">
            {notice}
          </p>
        )}
        {manualText && (
          <textarea
            readOnly
            aria-label="Shot list as text"
            rows={8}
            value={manualText}
            onFocus={(e) => e.currentTarget.select()}
            className="border-b border-charcoal/10 p-3 text-xs"
          />
        )}
        <ShotList
          shots={shots}
          cast={cast}
          guests={guests}
          seating={seating}
          event={event}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            setTab("shot");
          }}
          onChange={setShots}
        />
      </div>

      <div ref={inspector} className="flex min-w-0 flex-1 flex-col">
        <div data-tour="groupshots.tabs" className="border-b border-charcoal/10 p-3">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "shot", label: "Shot" },
              { value: "cast", label: "Who's who" },
              { value: "print", label: "Print" },
            ]}
          />
        </div>

        <div data-tour="groupshots.panel" className="flex-1 overflow-y-auto">
          {tab === "shot" &&
            (selectedShot ? (
              <ShotInspector shot={selectedShot} shots={shots} cast={cast} guests={guests} seating={seating} event={event} onChange={setShots} />
            ) : (
              <div className="hidden h-full items-center justify-center lg:flex">
                <Empty>Pick a shot on the left, or add one.</Empty>
              </div>
            ))}
          {tab === "cast" && <CastPanel cast={cast} guests={guests} event={event} onChange={setCast} />}
          {tab === "print" && <PrintPanel shots={shots} cast={cast} guests={guests} seating={seating} event={event} />}
        </div>
      </div>
    </div>
  );
}
