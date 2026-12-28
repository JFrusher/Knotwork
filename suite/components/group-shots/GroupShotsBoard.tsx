"use client";

import Link from "next/link";
import { useState } from "react";
import { Sparkles, Wand2 } from "lucide-react";
import { Button, Empty, Segmented } from "@/components/ui/controls";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { useRevealOnPhone } from "@/components/shell/LandscapeGate";
import { useCast, useEvent, useGuests, useSeating, useShots, useStatus, useWriters } from "@/lib/model/useSuite";
import { propose } from "@/lib/group-shots/propose";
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
  const inspector = useRevealOnPhone<HTMLDivElement>(selectedId);
  // The first is opened once, so a wide screen never starts mostly blank. Held by id, so a removal
  // leaves nothing open rather than putting another under the same buttons.
  const [openedId, setOpenedId] = useState<string | null>(null);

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
          <Empty>
            Nothing to photograph yet.{" "}
            <Link href="/guests" className="underline">
              Add your guests
            </Link>{" "}
            first.
          </Empty>
        </div>
      </>
    );
  }

  const all = shots.sections.flatMap((section) => section.shots);
  if (openedId === null && all[0]) setOpenedId(all[0].id);
  const selectedShot = all.find((shot) => shot.id === (selectedId ?? openedId));

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-var(--shell-header-h))] lg:flex-row">
      {undo}
      <div className="flex flex-col border-b border-charcoal/10 lg:w-96 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div data-tour="groupshots.seed" className="flex gap-2 border-b border-charcoal/10 p-3">
          <Button icon={Wand2} onClick={() => setShots({ ...shots, sections: propose(shots.sections, guests, seating, "template", event) })}>
            Seed the classic list
          </Button>
          <Button icon={Sparkles} onClick={() => setShots({ ...shots, sections: propose(shots.sections, guests, seating, "generate", event) })}>
            + families and groups
          </Button>
        </div>
        <ShotList
          shots={shots}
          cast={cast}
          guests={guests}
          seating={seating}
          event={event}
          selectedId={selectedShot?.id ?? null}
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
                <Empty>Add a shot on the left, or seed the classic list.</Empty>
              </div>
            ))}
          {tab === "cast" && <CastPanel cast={cast} guests={guests} event={event} onChange={setCast} />}
          {tab === "print" && <PrintPanel shots={shots} cast={cast} guests={guests} seating={seating} event={event} />}
        </div>
      </div>
    </div>
  );
}
