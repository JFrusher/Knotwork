"use client";

import { useState, type ReactNode } from "react";
import { DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection } from "@dnd-kit/core";
import { Check, GripVertical, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/controls";
import type { GuestRow } from "@/lib/guests/list";
import { nestPlaces, placeOf, sitsIn, type NestedPlace, type Place, type PlaceKind } from "@/lib/guests/places";
import { PlaceOptions } from "./PlaceFields";
import { NO_GROUP, NO_HOUSEHOLD } from "@/lib/guests/edit";

/** What is being dragged: some guests, or a whole household or subgroup. */
type Dragged = { guests: readonly string[]; name: string } | { place: Place };

/**
 * Everyone by who they belong with, as cards of names: tick people and press
 * "Put them here", or drag a name, or drag a whole household into a group. Dragging
 * is the quick way and never the only one: every move it makes is also a button
 * here or a choice in a place's Edit box.
 */
export function PlacesBoard({
  rows,
  shown,
  places,
  selected,
  onTick,
  onPut,
  onMove,
  onEdit,
  onNew,
}: {
  rows: readonly GuestRow[];
  /** The rows the filters let through; every place stays, to be put into. */
  shown: readonly GuestRow[];
  places: readonly Place[];
  selected: ReadonlySet<string>;
  onTick: (ids: readonly string[], on: boolean) => void;
  /** Into the place, or "" for out of all of them, or a "New household…" choice. */
  onPut: (ids: readonly string[], where: string) => void;
  onMove: (placeId: string, inside: string) => void;
  onEdit: (place: Place) => void;
  onNew: (kind: PlaceKind, inside: string) => void;
}) {
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }));

  const at = new Map<string, GuestRow[]>();
  for (const row of shown) {
    const id = placeOf(row.guest, places);
    at.set(id, [...(at.get(id) ?? []), row]);
  }
  const ticked = shown.filter((row) => selected.has(row.guest.id)).map((row) => row.guest.id);
  const everyoneIn = (from: readonly GuestRow[], id: string) => from.filter(({ guest }) => [guest.groupId, guest.subgroupId, guest.familyId].includes(id)).map((row) => row.guest.id);

  const takes = (what: Dragged, target: string) => {
    if ("guests" in what) return true;
    const holder = places.find((place) => place.id === target);
    return holder ? sitsIn(what.place.kind, holder.kind) : what.place.kind === "family";
  };
  // Places sit inside each other, so the one meant is the smallest under the pointer that takes it.
  const nearest: CollisionDetection = (args) => {
    const what = args.active.data.current as Dragged;
    const size = (id: string | number) => (args.droppableRects.get(id)?.width ?? 0) * (args.droppableRects.get(id)?.height ?? 0);
    return pointerWithin(args)
      .filter(({ id }) => takes(what, targetOf(id)))
      .sort((a, b) => size(a.id) - size(b.id));
  };

  const chips = (id: string, empty: string) => {
    const here = at.get(id) ?? [];
    if (here.length === 0) return empty ? <p className="text-xs text-slate">{empty}</p> : null;
    return (
      <ul className="flex flex-wrap gap-1.5">
        {here.map((row) => {
          const on = selected.has(row.guest.id);
          return (
            <li key={row.guest.id}>
              <Chip row={row} on={on} drags={on ? ticked : [row.guest.id]} onTick={() => onTick([row.guest.id], !on)} />
            </li>
          );
        })}
      </ul>
    );
  };
  const putHere = (id: string, name: string, already: readonly string[]) =>
    // Nothing to offer where all of them already are, whether straight in it or in a household there:
    // ticking a whole group must not offer to move its households.
    ticked.some((guest) => !already.includes(guest)) ? (
      <Button icon={Check} onClick={() => onPut(ticked, id)}>
        Put {ticked.length} here<span className="sr-only">, in {name}</span>
      </Button>
    ) : null;

  const card = (place: NestedPlace, depth: number): ReactNode => {
    const everyone = everyoneIn(rows, place.id);
    const visible = everyoneIn(shown, place.id);
    const all = visible.length > 0 && visible.every((id) => selected.has(id));
    const Heading = `h${depth + 2}` as "h2" | "h3" | "h4";
    return (
      <Zone key={place.id} id={place.id} label={place.path} className={depth === 0 ? "break-inside-avoid rounded-lg border border-charcoal/10 bg-parchment p-3" : "rounded border border-charcoal/10 bg-stone/30 p-2"} colour={place.colour}>
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            aria-label={`${all ? "Untick" : "Tick"} everyone in ${place.name}`}
            checked={all}
            disabled={visible.length === 0}
            onChange={() => onTick(visible, !all)}
          />
          <Heading className="min-w-0 flex-1 text-charcoal">
            <PlaceName place={place} />
            <span className="ml-2 text-xs text-slate">
              {place.kind === "group" ? "" : `${place.kind === "family" ? "household" : place.kind} · `}
              {everyone.length === 1 ? "1 guest" : `${everyone.length} guests`}
            </span>
          </Heading>
          <button type="button" onClick={() => onEdit(place)} className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs text-slate transition hover:bg-stone hover:text-charcoal">
            <Pencil size={12} aria-hidden /> Edit<span className="sr-only"> {place.name}</span>
          </button>
        </div>
        {chips(place.id, everyone.length === 0 ? "Nobody yet. Drag someone here, or tick them and press Put here." : "")}
        {place.within.map((inner) => card(inner, depth + 1))}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {putHere(place.id, place.name, everyone)}
          {place.kind === "group" ? <AddInside label="Subgroup" to={place.name} onClick={() => onNew("subgroup", place.id)} /> : null}
                  </div>
      </Zone>
    );
  };

  const loose = at.get("") ?? [];
  const allLoose = loose.length > 0 && loose.every((row) => selected.has(row.guest.id));
  return (
    <DndContext
      id="guest-places"
      sensors={sensors}
      collisionDetection={nearest}
      onDragStart={({ active }) => setDragged(active.data.current as Dragged)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={({ active, over }) => {
        setDragged(null);
        if (!over) return;
        const what = active.data.current as Dragged;
        const target = targetOf(over.id);
        if ("place" in what) {
          // A household split across groups sits in none, yet dropping it outside them all still takes its people out.
          if (!target || (what.place.subgroupId ?? what.place.groupId) !== target) onMove(what.place.id, target);
        } else if (what.guests.some((id) => placeOf(rows.find((row) => row.guest.id === id)!.guest, places) !== target)) onPut(what.guests, target);
      }}
    >
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button icon={Plus} onClick={() => onNew("group", "")}>
          New group
        </Button>
        <Button icon={Plus} onClick={() => onNew("family", "")}>
          New household
        </Button>
        <p className="text-sm text-slate">Drag a name to where it belongs, or tick a few and press “Put here”. Groups are how you know them; households are who shares an invitation.</p>
      </div>

      <Zone id="" label="In no group or household" className="mt-4 rounded-lg border border-dashed border-charcoal/25 p-3">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            aria-label={`${allLoose ? "Untick" : "Tick"} everyone in no group or household`}
            checked={allLoose}
            disabled={loose.length === 0}
            onChange={() =>
              onTick(
                loose.map((row) => row.guest.id),
                !allLoose,
              )
            }
          />
          <h2 className="font-display text-base text-charcoal">
            In no group or household<span className="ml-2 font-body text-xs text-slate">{loose.length === 1 ? "1 guest" : `${loose.length} guests`}</span>
          </h2>
        </div>
        {chips("", "Everyone shown has a place.")}
        <div className="empty:hidden">{putHere("", "no group or household", loose.map((row) => row.guest.id))}</div>
      </Zone>

      <div className="mt-4 gap-4 space-y-4 md:columns-2 xl:columns-3">{nestPlaces(places).map((place) => card(place, 0))}</div>

      {ticked.length > 0 ? (
        <div role="group" aria-label="Move the ticked guests" className="sticky bottom-3 z-30 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center gap-2 rounded-lg border border-gold/60 bg-parchment px-3 py-2 text-sm shadow-lg">
          <span className="text-charcoal">{ticked.length === 1 ? "One guest ticked" : `${ticked.length} guests ticked`}</span>
          {(["group", "household"] as const).map((of) => (
            <select key={of} aria-label={`Put them in a ${of}`} value="-" onChange={(event) => onPut(ticked, event.target.value)} className="max-w-40 rounded sm:max-w-60 border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold">
              <option value="-" disabled>
                {of === "group" ? "Group…" : "Household…"}
              </option>
              <option value={of === "group" ? NO_GROUP : NO_HOUSEHOLD}>None</option>
              <PlaceOptions places={places} of={of} />
            </select>
          ))}
          <Button onClick={() => onTick([...selected], false)}>Untick all</Button>
        </div>
      ) : null}

      <DragOverlay dropAnimation={null}>
        {dragged ? (
          <span className="inline-block rounded-full border border-gold bg-parchment px-3 py-1 text-sm whitespace-nowrap text-charcoal shadow-lg">
            {"place" in dragged ? dragged.place.name : dragged.guests.length === 1 ? dragged.name : `${dragged.guests.length} guests`}
          </span>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

const DROP = "into:";
const targetOf = (id: string | number) => String(id).slice(DROP.length);

/** Somewhere guests and places can be dropped, lit while what is held would land in it. */
function Zone({ id, label, colour, className, children }: { id: string; label: string; colour?: string | undefined; className: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${DROP}${id}` });
  return (
    <section ref={setNodeRef} aria-label={label} style={colour ? { borderLeft: `4px solid ${colour}` } : undefined} className={`space-y-2 ${className} ${isOver ? "ring-2 ring-gold" : ""}`}>
      {children}
    </section>
  );
}

/** A name to tick, or to drag. */
function Chip({ row, on, drags, onTick }: { row: GuestRow; on: boolean; drags: readonly string[]; onTick: () => void }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `guest:${row.guest.id}`, data: { guests: drags, name: row.name } satisfies Dragged });
  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={on}
      onClick={onTick}
      title={row.plusOne || undefined}
      {...listeners}
      className={`inline-flex min-h-7 cursor-grab items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm select-none ${on ? "border-gold bg-gold/20 text-charcoal" : "border-charcoal/15 bg-parchment text-charcoal hover:border-gold"} ${isDragging ? "opacity-40" : ""}`}
    >
      {on ? <Check size={12} aria-hidden /> : null}
      {row.name}
    </button>
  );
}

/** A household's or subgroup's name is its handle: it drags the whole of it into another group. A group sits in nothing, so it stays put. */
function PlaceName({ place }: { place: Place }) {
  const { setNodeRef, listeners } = useDraggable({ id: `place:${place.id}`, data: { place } satisfies Dragged, disabled: place.kind === "group" });
  return (
    <span ref={setNodeRef} {...listeners} className={`inline-flex items-center gap-1 font-display text-base ${place.kind === "group" ? "" : "cursor-grab select-none"}`}>
      {place.kind === "group" ? null : <GripVertical size={12} aria-hidden className="text-slate" />}
      {place.name}
    </span>
  );
}

function AddInside({ label, to, onClick }: { label: string; to: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-slate transition hover:bg-stone hover:text-charcoal">
      <Plus size={12} aria-hidden /> {label}<span className="sr-only"> in {to}</span>
    </button>
  );
}
