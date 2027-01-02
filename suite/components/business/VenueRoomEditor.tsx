"use client";

import { useEffect, useState } from "react";
import App from "@/apps/seating/App";
import { roomSource } from "@/apps/seating/store/roomSource";
import { resetSource, setSource } from "@/apps/seating/store/sliceBridge";
import { useStore } from "@/apps/seating/store/useStore";
import { drawLayout } from "@/components/venues/useVenuePage";
import { GuestRoom } from "@/components/share/GuestRoom";
import { Button } from "@/components/ui/controls";
import type { VenuePage } from "@/lib/venues/page";
import "@/apps/seating/styles/tokens.css";
import "@/apps/seating/styles/global.css";

type Room = VenuePage["layouts"][number]["room"];

/** Seating on one of a venue's layouts: every table and room tool, and nobody to seat. */
export default function VenueRoomEditor({ name, room, onChange, onDone }: { name: string; room: Room | undefined; onChange: (room: Room) => void; onDone: () => void }) {
  // The room as it was opened: from here Seating holds it, and `onChange` hears of each change.
  const [opened] = useState(() => ({ room, onChange }));
  const [ready, setReady] = useState(false);
  const [printed, setPrinted] = useState(room);

  useEffect(() => {
    // Seating keeps one store: what was picked up or left open last time must not carry over.
    const calm = () => {
      const seating = useStore.getState();
      seating.clearSelection();
      seating.closeModal();
      seating.setActiveTool("select");
    };
    calm();
    setSource(
      roomSource(opened.room, (next) => {
        const held = next as Room;
        setPrinted(held);
        opened.onChange(held);
      }),
    );
    setReady(true);
    return () => {
      calm();
      resetSource();
    };
  }, [opened]);

  const drawn = printed ? drawLayout(printed) : null;

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-4 py-2 print:hidden">
        <h2 className="text-lg text-charcoal">{name}</h2>
        <span className="flex gap-2">
          {drawn?.tables.length ? <Button onClick={() => window.print()}>Print floor plan</Button> : null}
          <Button tone="primary" onClick={onDone}>
            Back to your page
          </Button>
        </span>
      </div>
      {/* Seating's own height is the whole screen under the header; here a title bar sits above it. */}
      <div className="h-[calc(100dvh-var(--shell-header-h)-3.5rem)] print:hidden">
        <div className="seating-scope" style={{ height: "100%" }}>{ready ? <App /> : null}</div>
      </div>
      {drawn?.tables.length ? (
        <div className="hidden print:block">
          <GuestRoom snapshot={drawn} highlight={null} label={`Floor plan of ${name}`} zoomLabel="Zoom in" />
        </div>
      ) : null}
    </>
  );
}
