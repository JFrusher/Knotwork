"use client";

import { Dialog } from "@/components/ui/Dialog";
import { KeepItSafe } from "@/components/shell/KeepItSafe";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, FileSpreadsheet, FileUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { DIETARY_KEYS, dietaryLabel, type DietaryKey } from "@/lib/model/dietary";
import { sideLabel } from "@/lib/model/partners";
import { guestName, readGuests, readSeating } from "@/lib/model/slices";
import { householdAddress, householdId } from "@/lib/guests/households";
import { readEvents, readRsvp, type RsvpEvent } from "@/lib/rsvp/settings";
import { invitedWith } from "@/lib/rsvp/dining";
import { useEveningOnly } from "@/lib/rsvp/useEveningOnly";
import { useSelectFromAddress } from "@/components/shell/useSelectFromAddress";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";
import { addOneGuest, NO_GROUP, NO_HOUSEHOLD, changeGuests, dropGuests, editPlace, joinPlaces, makePlace, movePlace, placeGuests, removePlace, seatGuests, type GuestChange, type GuestSlices, type NewPlace } from "@/lib/guests/edit";
import { namedBy, placeOf, placesIn, type Place, type PlaceKind } from "@/lib/guests/places";
import { download } from "@/lib/data/file";
import { gather, guestRows, guestsCsv, NO_FILTER, replyProgress, shownRows, type GatherBy, type GuestRow, type ListFilter, type ListSort, type SortKey } from "@/lib/guests/list";
import { Button, Empty, IconButton, Segmented } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { Rolling } from "@/components/ui/Rolling";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { useGuestImport } from "@/components/shell/guestImportPanel";
import { ThankYous } from "./ThankYous";
import { RsvpButton, RsvpSetup } from "./RsvpSetup";
import { RsvpInbox } from "./RsvpInbox";
import { AddGuestDialog } from "./AddGuestDialog";
import { FirstQuestions } from "./FirstQuestions";
import { draftPlace, EditPlaceDialog, newKind, NewPlaceDialog, PlaceOptions } from "./PlaceFields";
import { PlacesBoard } from "./PlacesBoard";

const REPLIES: Array<{ value: RsvpStatus; label: string }> = [
  { value: "confirmed", label: "Yes" },
  { value: "pending", label: "Not yet" },
  { value: "declined", label: "No" },
];

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The slices as stored now: each change starts from the latest, not from the last render. */
export function stored(): GuestSlices {
  const { raw } = useKnotworkStore.getState();
  return { guests: isRecord(raw["guests"]) ? raw["guests"] : {}, seating: isRecord(raw["seating"]) ? raw["seating"] : {} };
}

/**
 * Everyone on the list, as a table: find anyone, change a reply, a side, what
 * they eat, who they belong with or where they sit, and change many at once.
 *
 * It keeps no copy of the list. It reads the wedding and writes it, as Group
 * shots does, so its changes are on the one undo stack and in every tool the
 * moment they are made. Table, group and family moves go through Seating's own commands — see
 * `lib/guests/edit`.
 */
export function GuestsPage() {
  const status = useKnotworkStore((s) => s.status);
  const doc = useKnotworkStore((s) => s.doc);
  const showImport = useGuestImport((s) => s.show);
  const confirm = useConfirm();

  const [rsvpOpen, setRsvpOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [asked, setFilter] = useState<ListFilter>(NO_FILTER);
  const [gathered, setGathered] = useState<GatherBy | "">("");
  const [view, setView] = useState<"list" | "places">("list");
  const [editing, setEditing] = useState<Place | null>(null);
  const [renaming, setRenaming] = useState<GuestRow["guest"] | null>(null);
  const [making, setMaking] = useState<{ start: NewPlace; ids: readonly string[] } | null>(null);
  // A link to one guest, group or family — the command palette's — opens the
  // list found to them. By id: a name is looked up here, never in the address.
  const findGuest = useCallback((id: string) => {
    const { doc } = useKnotworkStore.getState();
    const guest = readGuests(doc)[id];
    if (guest) setFilter({ ...NO_FILTER, text: guestName(guest) });
    else if (placesIn(readSeating(doc), readGuests(doc)).some((place) => place.id === id)) setFilter({ ...NO_FILTER, group: id });
  }, []);
  useSelectFromAddress(findGuest);
  const [sort, setSort] = useState<ListSort>({ key: "name", direction: "ascending" });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const rows = useMemo(() => guestRows(doc), [doc]);
  const events = useMemo(() => readEvents(doc), [doc]);
  const progress = useMemo(() => replyProgress(rows), [rows]);
  const places = useMemo(() => placesIn(readSeating(doc), readGuests(doc)), [doc]);
  // Filtered to a place that has since been removed or joined is filtered to nothing, not to nobody.
  const filter = useMemo(() => (["all", "none"].includes(asked.group) || places.some((p) => p.id === asked.group) ? asked : { ...asked, group: "all" }), [asked, places]);
  const shown = useMemo(() => shownRows(rows, filter, sort), [rows, filter, sort]);
  const tables = useMemo(() => {
    const all = Object.values(readSeating(doc).tables);
    return all
      .map((table) => ({ id: table.id, label: table.label || "Unnamed table", free: table.capacity - table.assignedGuestIds.filter(Boolean).length }))
      .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  }, [doc]);

  const evening = useEveningOnly();

  if (status !== "ready") return <div className="mx-auto mt-10 h-40 max-w-7xl animate-pulse rounded-lg bg-stone" />;

  // Only what can be seen is acted on: a filter changed after ticking must not
  // leave hidden guests in the change.
  const chosenRows = shown.filter((row) => selected.has(row.guest.id));
  const chosen = chosenRows.map((row) => row.guest.id);
  const chosenTags = [...new Set(chosenRows.flatMap((row) => row.guest.tags))].sort();

  const change = (ids: readonly string[], what: GuestChange, label: string, also?: [readonly string[], GuestChange]) => {
    const before = stored();
    const first = changeGuests(before, ids, what);
    const next = also ? changeGuests(first, ...also) : first;
    useKnotworkStore.getState().setSlices([["guests", next.guests], ...(next.seating === before.seating ? [] : [["seating", next.seating] as ["seating", unknown]])], { label });
  };
  const everyone = readGuests(doc);
  const household = (guest: Guest) => Object.values(everyone).filter((other) => householdId(other, everyone) === householdId(guest, everyone)).map((other) => other.id);
  /** How many of the ticked guests would need a chair they do not have yet. */
  const joining = (tableId: string) => chosenRows.filter((row) => row.guest.assignedTableId !== tableId).length;
  const seat = (ids: readonly string[], tableId: string | null) => {
    const next = seatGuests(stored(), tableId === null ? ids : ids.filter((id) => !evening.has(id)), tableId);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "seating" });
  };
  const keep = (next: GuestSlices) => useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "groups and households" });
  const place = (ids: readonly string[], where: string | NewPlace) => {
    const { slices, id } = typeof where === "string" ? { slices: stored(), id: where } : makePlace(stored(), where);
    keep(placeGuests(slices, ids, id));
    // On the cards the next thing is the next few people; the list keeps its ticks for another change to the same ones.
    if (view === "places") setSelected((was) => new Set([...was].filter((each) => !ids.includes(each))));
  };
  /** A name for a new one. A subgroup starts in `inside`, else in its guests' group; a household is named for their surname. */
  const startPlace = (ids: readonly string[], kind: PlaceKind, inside = "") => {
    const them = rows.filter((row) => ids.includes(row.guest.id)).map((row) => row.guest);
    const shared = (key: "groupId" | "lastName") => (them[0] && them.every((guest) => guest[key] === them[0]![key]) ? (them[0][key] ?? "") : "");
    setMaking({ ids, start: draftPlace(kind, inside || shared("groupId"), places, kind === "family" ? shared("lastName").trim() : "") });
  };
  /** Into the place chosen, or first a name for the new one. */
  const choosePlace = (ids: readonly string[], value: string) => {
    const kind = newKind(value);
    if (kind) startPlace(ids, kind);
    else place(ids, value);
  };
  /** What a place's going breaks elsewhere, said before it goes. */
  const lost = (going: Place, alsoGoing: readonly Place[] = []) => {
    const naming = namedBy(doc, [going, ...alsoGoing]);
    return (
      <>
        {naming.length > 0 ? <p>{naming.join(" and ")} still pick people by this {going.kind === "family" ? "household" : going.kind}, and will not find them until you change that.</p> : null}
        {going.kind === "family" && Object.keys(readRsvp(doc).links).length > 0 ? <p>If you have sent this household their own reply link, it stops finding their names.</p> : null}
      </>
    );
  };
  const removeOne = async (going: Place) => {
    const ok = await confirm({
      title: `Remove ${going.name}?`,
      body: (
        <>
          <p>Only the {going.kind === "family" ? "household" : going.kind} goes. Everyone in it stays on the list{going.kind === "family" ? "" : ", and their households stay as they are"}. {going.kind === "group" ? "Its subgroups go too. " : ""}Undo brings it back.</p>
          {lost(going, going.kind === "group" ? places.filter((p) => p.kind === "subgroup" && p.groupId === going.id) : [])}
        </>
      ),
      action: "Remove it",
      tone: "danger",
    });
    if (ok) keep(removePlace(stored(), going.id));
  };
  const joinOne = async (going: Place, into: Place) => {
    const ok = await confirm({
      title: `Join ${going.name} to ${into.name}?`,
      body: (
        <>
          <p>Everyone in {going.name} moves to {into.path}, and {going.name} goes. Undo brings it back.</p>
          {lost(going)}
        </>
      ),
      action: "Join them",
    });
    if (ok) keep(joinPlaces(stored(), going.id, into.id));
  };
  const add = (who: Parameters<typeof addOneGuest>[1], tableId: string | null, where: ReadonlyArray<string | NewPlace>) => {
    let slices = stored();
    const ids = where.map((each) => {
      if (typeof each === "string") return each;
      const made = makePlace(slices, each);
      slices = made.slices;
      return made.id;
    });
    const next = addOneGuest(slices, who, tableId, ids);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "adding a guest" });
    return ids;
  };
  const remove = async (ids: readonly string[]) => {
    const ok = await confirm({
      title: ids.length === 1 ? "Take this guest off the list?" : `Take ${ids.length} guests off the list?`,
      body: "They come out of their table, their group and the group shots' list of people too. Undo brings them back.",
      action: "Take them off",
      tone: "danger",
    });
    if (!ok) return;
    const next = dropGuests(stored(), ids);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "removing guests" });
    setSelected((was) => new Set([...was].filter((id) => !ids.includes(id))));
    // The row that had focus is gone: hand it to the next guest's tick box, not the top of the page.
    const after = shown.slice(shown.findIndex((row) => ids.includes(row.guest.id))).find((row) => !ids.includes(row.guest.id));
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-charis="guest:${after?.guest.id}"] input[type=checkbox]`)?.focus());
  };

  const toggle = (id: string) =>
    setSelected((was) => {
      const next = new Set(was);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allShown = shown.length > 0 && chosen.length === shown.length;

  const sides: Array<{ value: Side; label: string }> = [
    { value: "", label: "Not said" },
    { value: "a", label: sideLabel("a", doc.event) },
    { value: "b", label: sideLabel("b", doc.event) },
    { value: "both", label: sideLabel("both", doc.event) },
  ];
  const filtering = JSON.stringify(filter) !== JSON.stringify(NO_FILTER);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <ToolUndo />
      <KeepItSafe />
      <RsvpSetup open={rsvpOpen} onClose={() => setRsvpOpen(false)} />
      <AddGuestDialog open={adding} onClose={() => setAdding(false)} sides={sides} tables={tables} places={places} onAdd={add} />
      <NewPlaceDialog
        start={making?.start ?? null}
        who={!making?.ids.length ? "" : making.ids.length === 1 ? (rows.find((row) => row.guest.id === making.ids[0])?.name ?? "this guest") : `${making.ids.length} guests`}
        places={places}
        onClose={() => setMaking(null)}
        onMake={(made) => {
          place(making!.ids, made);
          setMaking(null);
        }}
      />
      <EditPlaceDialog
        place={editing}
        places={places}
        onClose={() => setEditing(null)}
        onSave={(id, to) => keep(editPlace(stored(), id, to))}
        onJoin={(going, into) => void joinOne(going, into)}
        onRemove={(going) => void removeOne(going)}
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-charcoal">Guests</h1>
          <p className="mt-1 text-sm text-slate">
            {rows.length === 1 ? "One guest" : `${rows.length} guests`} on the list
            {filtering ? ` · showing ${shown.length}` : ""} · <Rolling value={rows.filter((row) => row.guest.rsvpStatus === "confirmed").length} /> said yes
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <RsvpButton onOpen={() => setRsvpOpen(true)} />
          <Button icon={FileSpreadsheet} disabled={rows.length === 0} onClick={() => download(`${[doc.event.coupleNames, doc.event.date, "guests"].filter(Boolean).join(" ").replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`, guestsCsv(rows, doc), "text/csv")}>
            Download CSV
          </Button>
          <Button icon={FileUp} onClick={showImport}>
            Import guests
          </Button>
          <Button tone="primary" icon={Plus} onClick={() => setAdding(true)}>
            Add guest
          </Button>
        </div>
      </div>

      <RsvpInbox />

      <FirstQuestions about="households" />

      {rows.length === 0 ? (
        <div className="mt-10">
          <Empty>No guest list yet. Import one, or paste names in setup — everything else is built on it.</Empty>
        </div>
      ) : (
        <>
          <ReplyProgress progress={progress} />
          <div role="group" aria-label="Show guests as" className="mt-6 w-72">
            <Segmented value={view} onChange={setView} options={[{ value: "list", label: "List" }, { value: "places", label: "Groups and households" }]} />
          </div>
          <div data-tour="guests.filters" role="search" className="mt-4 flex flex-wrap items-end gap-3">
            <Labelled label="Find">
              <input
                type="search"
                value={filter.text}
                onChange={(event) => setFilter({ ...filter, text: event.target.value })}
                placeholder="Name, household, table, food or tag"
                className={`${CONTROL} w-56`}
              />
            </Labelled>
            <Labelled label="Reply">
              <select value={filter.reply} onChange={(event) => setFilter({ ...filter, reply: event.target.value as ListFilter["reply"] })} className={CONTROL}>
                <option value="all">Any</option>
                {REPLIES.map((reply) => (
                  <option key={reply.value} value={reply.value}>
                    {reply.label}
                  </option>
                ))}
              </select>
            </Labelled>
            <Labelled label="Side">
              <select value={filter.side} onChange={(event) => setFilter({ ...filter, side: event.target.value as ListFilter["side"] })} className={CONTROL}>
                <option value="all">Any</option>
                {sides.map((side) => (
                  <option key={side.value} value={side.value}>
                    {side.label}
                  </option>
                ))}
              </select>
            </Labelled>
            <Labelled label="Table">
              <select value={filter.table} onChange={(event) => setFilter({ ...filter, table: event.target.value })} className={CONTROL}>
                <option value="all">Any</option>
                <option value="none">No table yet</option>
                {tables.map((table) => (
                  <option key={table.id} value={table.id}>
                    {table.label}
                  </option>
                ))}
              </select>
            </Labelled>
            {places.length > 0 ? (
              <Labelled label="Group or household">
                <select value={filter.group} onChange={(event) => setFilter({ ...filter, group: event.target.value })} className={CONTROL}>
                  <option value="all">Any</option>
                  <option value="none">In none</option>
                  <PlaceOptions places={places} makes={false} />
                </select>
              </Labelled>
            ) : null}
            {places.length > 0 && view === "list" ? (
              <Labelled label="Gather by">
                <select value={gathered} onChange={(event) => setGathered(event.target.value as GatherBy | "")} className={CONTROL}>
                  <option value="">Nothing, one list</option>
                  <option value="family">Household</option>
                  <option value="group">Group and subgroup</option>
                </select>
              </Labelled>
            ) : null}
            <Labelled label="Food">
              <select value={filter.dietary} onChange={(event) => setFilter({ ...filter, dietary: event.target.value as ListFilter["dietary"] })} className={CONTROL}>
                <option value="all">Anything</option>
                <option value="any">Any requirement</option>
                {DIETARY_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {dietaryLabel(key)}
                  </option>
                ))}
              </select>
            </Labelled>
            {filtering ? <Button onClick={() => setFilter(NO_FILTER)}>Show everyone</Button> : null}
          </div>

          {chosen.length > 0 && view === "list" ? (
            <div role="group" aria-label="Change the ticked guests" className="fixed inset-x-2 bottom-2 z-40 mx-auto flex max-h-[45dvh] max-w-5xl flex-wrap items-center gap-2 overflow-y-auto rounded-lg border border-gold bg-parchment py-2 pr-16 pl-4 text-sm shadow-lg">
              <span className="text-charcoal">{chosen.length === 1 ? "One guest ticked" : `${chosen.length} guests ticked`}</span>
              <select aria-label="Set their reply" value="" onChange={(event) => change(chosen, { rsvpStatus: event.target.value as RsvpStatus }, "replies")} className={CONTROL}>
                <option value="" disabled>
                  Reply…
                </option>
                {REPLIES.map((reply) => (
                  <option key={reply.value} value={reply.value}>
                    {reply.label}
                  </option>
                ))}
              </select>
              {events.length > 0 ? (
                <select
                  aria-label="Invite them to"
                  value="-"
                  onChange={(event) => {
                    // An imported event's id may hold a colon of its own.
                    const [how, ...rest] = event.target.value.split(":");
                    const id = rest.join(":");
                    change(chosen, how === "only" ? { invitedTo: [id] } : { alsoInvite: id, events }, "invitations");
                  }}
                  className={CONTROL}
                >
                  <option value="-" disabled>
                    Invite to…
                  </option>
                  {events.map((e) => (
                    <option key={`only:${e.id}`} value={`only:${e.id}`}>
                      Only {e.name}
                    </option>
                  ))}
                  {events.map((e) => (
                    <option key={`also:${e.id}`} value={`also:${e.id}`}>
                      Also {e.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <select aria-label="Set their side" value="-" onChange={(event) => change(chosen, { side: event.target.value as Side }, "sides")} className={CONTROL}>
                <option value="-" disabled>
                  Side…
                </option>
                {sides.map((side) => (
                  <option key={side.value} value={side.value}>
                    {side.label}
                  </option>
                ))}
              </select>
              <select aria-label="Move them to a table" value="-" onChange={(event) => seat(chosen, event.target.value === "" ? null : event.target.value)} className={CONTROL}>
                <option value="-" disabled>
                  Table…
                </option>
                <option value="">No table</option>
                {tables.map((table) => (
                  <option key={table.id} value={table.id} disabled={joining(table.id) > table.free}>
                    {table.label} — {table.free > 0 ? `${table.free} free` : "full"}
                  </option>
                ))}
              </select>
              {(["group", "household"] as const).map((of) => (
                <select key={of} aria-label={`Put them in a ${of}`} value="-" onChange={(event) => choosePlace(chosen, event.target.value)} className={CONTROL}>
                  <option value="-" disabled>
                    {of === "group" ? "Group…" : "Household…"}
                  </option>
                  <option value={of === "group" ? NO_GROUP : NO_HOUSEHOLD}>None</option>
                  <PlaceOptions places={places} of={of} />
                </select>
              ))}
              <TagAdder onAdd={(tag) => change(chosen, { addTag: tag }, "tags")} />
              {chosenTags.length > 0 ? (
                <select aria-label="Take a tag off them" value="-" onChange={(event) => change(chosen, { removeTag: event.target.value }, "tags")} className={CONTROL}>
                  <option value="-" disabled>
                    Remove a tag…
                  </option>
                  {chosenTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              ) : null}
              <Button tone="danger" icon={Trash2} onClick={() => void remove(chosen)}>
                Take off the list
              </Button>
              <Button onClick={() => setSelected(new Set())}>Untick all</Button>
            </div>
          ) : null}

          {view === "places" ? (
            <div data-tour="guests.list">
            <PlacesBoard
              rows={rows}
              shown={shown}
              places={places}
              selected={selected}
              onTick={(ids, on) => setSelected((was) => new Set(on ? [...was, ...ids] : [...was].filter((id) => !ids.includes(id))))}
              onPut={choosePlace}
              onMove={(id, inside) => keep(movePlace(stored(), id, inside))}
              onEdit={setEditing}
              onNew={(kind, inside) => startPlace(chosen, kind, inside)}
            />
            </div>
          ) : (
          <div data-tour="guests.list" className="mt-4 overflow-x-auto rounded-lg border border-charcoal/10">
            <table className="w-full text-left text-sm max-sm:block [&_thead]:max-sm:block [&_tbody]:max-sm:block [&_thead_tr]:max-sm:flex [&_thead_tr]:max-sm:items-center [&_thead_th:not(:first-child)]:max-sm:hidden">
              <thead className="bg-stone/60 text-xs tracking-wide text-slate uppercase">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={allShown ? "Untick everyone shown" : "Tick everyone shown"}
                      checked={allShown}
                      onChange={() => setSelected(allShown ? new Set() : new Set(shown.map((row) => row.guest.id)))}
                    />
                  </th>
                  <td className="flex flex-wrap items-center gap-2 py-1 sm:hidden">
                    <label className="flex items-center gap-2 normal-case">
                      Sort by
                      <select value={sort.key} onChange={(event) => setSort({ key: event.target.value as SortKey, direction: "ascending" })} className={CONTROL}>
                        <option value="name">Name</option>
                        <option value="reply">Reply</option>
                        <option value="side">Side</option>
                        <option value="group">Group</option>
                        <option value="household">Household</option>
                        <option value="dietary">Food</option>
                        <option value="table">Table</option>
                      </select>
                    </label>
                    <Button onClick={() => setSort({ ...sort, direction: sort.direction === "ascending" ? "descending" : "ascending" })}>Reverse order</Button>
                  </td>
                  <SortHeader label="Name" by="name" sort={sort} onSort={setSort} />
                  <th scope="col" className="px-3 py-2 font-normal" title="What the place cards and plans call them, when it is not their name">
                    Known as
                  </th>
                  <SortHeader label="Reply" by="reply" sort={sort} onSort={setSort} />
                  <SortHeader label="Side" by="side" sort={sort} onSort={setSort} />
                  <SortHeader label="Group" by="group" sort={sort} onSort={setSort} />
                  <SortHeader label="Household" by="household" sort={sort} onSort={setSort} />
                  <SortHeader label="Food" by="dietary" sort={sort} onSort={setSort} />
                  <SortHeader label="Table" by="table" sort={sort} onSort={setSort} />
                  <th scope="col" className="px-3 py-2 font-normal">
                    Tags
                  </th>
                </tr>
              </thead>
              {(gathered && places.length > 0 ? gather(shown, gathered) : [{ id: "", name: "", rows: shown, replied: 0, asked: 0 }]).map((section) => {
                const ids = section.rows.map((row) => row.guest.id);
                const all = ids.every((id) => selected.has(id));
                const name = section.name || (gathered === "family" ? "No household" : "No group");
                return (
                  <tbody key={section.id || "none"}>
                    {gathered && places.length > 0 && ids.length > 0 ? (
                      <tr className="border-t border-charcoal/10 bg-stone/40">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={`${all ? "Untick" : "Tick"} everyone in ${name}`}
                            checked={all}
                            onChange={() => setSelected((was) => new Set(all ? [...was].filter((id) => !ids.includes(id)) : [...was, ...ids]))}
                          />
                        </td>
                        <th scope="rowgroup" colSpan={9} className="px-3 py-2 text-left font-normal">
                          <span className="inline-flex items-center gap-2">
                            <Swatch colour={places.find((p) => p.id === section.id)?.colour} />
                            <span className="font-display text-base text-charcoal">{name}</span>
                            <span className="text-xs text-slate">
                              {ids.length === 1 ? "1 guest" : `${ids.length} guests`} · {section.replied} of {section.asked} replied
                            </span>
                            {section.id ? <EditSection place={places.find((p) => p.id === section.id)} onEdit={setEditing} /> : null}
                          </span>
                        </th>
                      </tr>
                    ) : null}
                    {section.rows.map((row) => (
                      <GuestLine
                        key={row.guest.id}
                        row={row}
                        ticked={selected.has(row.guest.id)}
                        onTick={() => toggle(row.guest.id)}
                        sides={sides}
                        events={events}
                        tables={tables}
                        places={places}
                        onChange={(what, label) => change([row.guest.id], what, label)}
                        onSeat={(tableId) => seat([row.guest.id], tableId)}
                        guests={everyone}
                        evening={evening.has(row.guest.id)}
                        onPlace={(value) => choosePlace([row.guest.id], value)}
                        onRename={() => setRenaming(row.guest)}
                      />
                    ))}
                  </tbody>
                );
              })}
            </table>
            {shown.length === 0 ? <p className="px-4 py-6 text-sm text-slate">Nobody on the list matches.</p> : null}
          </div>
          )}
          <ThankYous />
          {/* Room to scroll the last rows out from under the bar. */}
          {chosen.length > 0 && view === "list" ? <div aria-hidden className="h-[45dvh] sm:h-28" /> : null}
          <Dialog open={renaming !== null} onClose={() => setRenaming(null)} labelledBy="rename-guest-title" width="max-w-md">
            {renaming ? (
              <form
                className="p-6"
                onSubmit={(event) => {
                  event.preventDefault();
                  const typed = new FormData(event.currentTarget);
                  const [firstName, lastName, email] = ["firstName", "lastName", "email"].map((key) => String(typed.get(key)).trim()) as [string, string, string];
                  // Against what the box opened with, so saving a name never rewrites the household's address.
                  const box = event.currentTarget.elements.namedItem("postalAddress") as HTMLTextAreaElement;
                  const moved: [string[], GuestChange] | undefined = box.value === box.defaultValue ? undefined : [household(renaming), { postalAddress: box.value.trim() }];
                  // Only when it was changed: a rename must not show in the history as a child tick too.
                  const child = typed.has("child");
                  change([renaming.id], { firstName, lastName, email, ...(child === (renaming.child ?? false) ? {} : { child }) }, "a name", moved);
                  setRenaming(null);
                }}
              >
                <h2 id="rename-guest-title" className="font-display text-2xl text-charcoal">
                  Name, email and address
                </h2>
                {(
                  [
                    ["firstName", "First name", "text"],
                    ["lastName", "Last name", "text"],
                    ["email", "Email", "email"],
                  ] as const
                ).map(([key, label, type]) => (
                  <label key={key} className="mt-3 block text-xs">
                    {label}
                    <input name={key} type={type} required={key === "firstName"} defaultValue={renaming[key]} className={`${CONTROL} mt-1 w-full`} />
                  </label>
                ))}
                <label className="mt-3 flex items-center gap-2 text-sm text-charcoal">
                  <input type="checkbox" name="child" defaultChecked={renaming.child ?? false} />
                  Child
                </label>
                <label className="mt-3 block text-xs">
                  Postal address
                  <textarea name="postalAddress" rows={4} defaultValue={householdAddress(renaming, everyone)} className={`${CONTROL} mt-1 w-full`} />
                </label>
                {household(renaming).length > 1 ? <p className="mt-1 text-xs text-slate">One address for their household of {household(renaming).length}.</p> : null}
                <div className="mt-4 flex justify-end gap-2">
                  <span className="mr-auto">
                    <Button
                      tone="danger"
                      icon={Trash2}
                      onClick={() => {
                        setRenaming(null);
                        void remove([renaming.id]);
                      }}
                    >
                      Take off the list
                    </Button>
                  </span>
                  <Button onClick={() => setRenaming(null)}>Cancel</Button>
                  <button type="submit" className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal hover:bg-gold/25">
                    Save
                  </button>
                </div>
              </form>
            ) : null}
          </Dialog>
        </>
      )}
    </div>
  );
}

/** Who has answered, in all and by group, so a chase can start with the group furthest behind. */
function ReplyProgress({ progress }: { progress: ReturnType<typeof replyProgress> }) {
  const { replied, total, groups } = progress;
  if (total === 0) return null;
  return (
    <section aria-label="Replies so far" className="mt-6 text-sm text-slate">
      <p>
        <span className="text-charcoal">{replied} of {total}</span> have replied
        {groups.length > 1 ? (
          <>
            {" "}·{" "}
            {groups.map((group) => `${group.name} ${group.replied}/${group.total}`).join(" · ")}
          </>
        ) : null}
      </p>
      <div role="img" aria-label={`${Math.round((replied / total) * 100)} percent replied`} className="mt-1 h-1.5 w-full max-w-md overflow-hidden rounded bg-stone">
        <div className="h-full bg-gold" style={{ width: `${(replied / total) * 100}%` }} />
      </div>
    </section>
  );
}

function EditSection({ place, onEdit }: { place: Place | undefined; onEdit: (place: Place) => void }) {
  return place ? <IconButton icon={Pencil} label={`Edit ${place.name}`} onClick={() => onEdit(place)} /> : null;
}

/** A group's or family's own colour, as Seating draws it. */
function Swatch({ colour }: { colour: string | undefined }) {
  return colour ? <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour }} /> : null;
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-slate">
      {label}
      {children}
    </label>
  );
}

/** On a phone each guest is a card with no column headings over it, so the box names itself. */
function CardLabel({ children }: { children: string }) {
  return (
    <span aria-hidden className="block text-xs text-slate sm:hidden">
      {children}
    </span>
  );
}

function SortHeader({ label, by, sort, onSort }: { label: string; by: SortKey; sort: ListSort; onSort: (sort: ListSort) => void }) {
  const active = sort.key === by;
  const Arrow = sort.direction === "ascending" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? sort.direction : "none"} className="px-3 py-2 font-normal">
      <button
        type="button"
        onClick={() => onSort({ key: by, direction: active && sort.direction === "ascending" ? "descending" : "ascending" })}
        className={`inline-flex items-center gap-1 uppercase ${active ? "text-charcoal" : "hover:text-charcoal"}`}
      >
        {label}
        {active ? <Arrow size={12} aria-hidden /> : null}
      </button>
    </th>
  );
}

function GuestLine({
  row,
  ticked,
  onTick,
  sides,
  events,
  tables,
  places,
  onChange,
  onSeat,
  guests,
  evening,
  onPlace,
  onRename,
}: {
  row: GuestRow;
  ticked: boolean;
  onTick: () => void;
  sides: Array<{ value: Side; label: string }>;
  events: RsvpEvent[];
  tables: Array<{ id: string; label: string; free: number }>;
  onChange: (what: GuestChange, label: string) => void;
  onSeat: (tableId: string | null) => void;
  guests: Record<string, Guest>;
  evening: boolean;
  places: Place[];
  onPlace: (value: string) => void;
  onRename: () => void;
}) {
  const { guest, name } = row;
  const invited = events.length > 0 ? invitedWith(guest, guests, events).map((e) => e.id) : [];
  const at = { group: placeOf({ ...guest, familyId: null }, places), household: guest.familyId ?? "" };
  return (
    <tr data-charis={`guest:${guest.id}`} className={`max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:py-2 max-sm:[&>td]:order-2 border-t border-charcoal/10 ${ticked ? "bg-gold/10" : ""}`}>
      <td className="px-3 py-1.5 max-sm:!order-none">
        <input type="checkbox" aria-label={`Tick ${name}`} checked={ticked} onChange={onTick} />
      </td>
      <th scope="row" className="px-3 py-1.5 font-normal text-charcoal max-sm:order-1 max-sm:w-[calc(100%-3.5rem)]">
        <span className="flex items-center justify-between gap-2">
          {name}
          <IconButton icon={Pencil} label={`Edit ${name}’s name, email and address`} onClick={onRename} />
        </span>
        {guest.child ? <span className="block text-xs text-slate">Child</span> : null}
        {row.plusOne ? <span className="block text-xs text-slate">{row.plusOne}</span> : null}
      </th>
      <td className="px-3 py-1.5">
        <CardLabel>Known as</CardLabel>
        {/* Keyed on the stored words, so an undo shows through. */}
        <input
          key={guest.knownAs}
          aria-label={`What the stationery calls ${name}`}
          defaultValue={guest.knownAs}
          placeholder="—"
          onBlur={(event) => {
            const knownAs = event.target.value.trim();
            if (knownAs !== guest.knownAs) onChange({ knownAs }, "what they are known as");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className={`${CONTROL} w-32`}
        />
      </td>
      <td className="px-3 py-1.5 max-sm:!order-1">
        <CardLabel>Reply</CardLabel>
        <span className="flex items-center gap-2">
          <select aria-label={`Reply from ${name}`} value={guest.rsvpStatus} onChange={(event) => onChange({ rsvpStatus: event.target.value as RsvpStatus }, "a reply")} className={CONTROL}>
            {REPLIES.map((reply) => (
              <option key={reply.value} value={reply.value}>
                {reply.label}
              </option>
            ))}
          </select>
          <ReplyTick status={guest.rsvpStatus} />
          {row.online ? <span className="text-xs text-slate" title="Answered through the RSVP link">online</span> : null}
        </span>
        {events.length > 0 ? (
          <span role="group" aria-label={`What ${name} is invited to`} className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {events.map((e) => (
              <label key={e.id} className="flex items-center gap-1 text-xs text-charcoal">
                <input
                  type="checkbox"
                  checked={invited.includes(e.id)}
                  // None ticked means "the usual" to every reader, so the last tick stays.
                  disabled={invited.length === 1 && invited[0] === e.id}
                  onChange={(event) => onChange({ invitedTo: event.target.checked ? [...invited, e.id] : invited.filter((id) => id !== e.id) }, "an invitation")}
                />
                {e.name}
              </label>
            ))}
          </span>
        ) : null}
      </td>
      <td className="px-3 py-1.5">
        <CardLabel>Side</CardLabel>
        <select aria-label={`${name}’s side`} value={guest.side} onChange={(event) => onChange({ side: event.target.value as Side }, "a side")} className={CONTROL}>
          {sides.map((side) => (
            <option key={side.value} value={side.value}>
              {side.label}
            </option>
          ))}
        </select>
      </td>
      {(["group", "household"] as const).map((of) => (
        <td key={of} className="px-3 py-1.5">
          <CardLabel>{of === "group" ? "Group" : "Household"}</CardLabel>
          <span className="flex items-center gap-2">
            <Swatch colour={places.find((place) => place.id === at[of])?.colour} />
            <select aria-label={`${name}’s ${of}`} value={at[of]} onChange={(event) => onPlace(event.target.value || (of === "group" ? NO_GROUP : NO_HOUSEHOLD))} className={`${CONTROL} w-40`}>
              <option value="">None</option>
              <PlaceOptions places={places} of={of} />
            </select>
          </span>
        </td>
      ))}
      <td className="px-3 py-1.5">
        <CardLabel>Food</CardLabel>
        {/* Keyed on the stored words, so an undo shows through. */}
        <input
          key={guest.dietaryRaw}
          aria-label={`What ${name} eats`}
          defaultValue={guest.dietaryRaw}
          placeholder="—"
          onBlur={(event) => {
            if (event.target.value !== guest.dietaryRaw) onChange({ dietaryRaw: event.target.value.trim() }, "a dietary note");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className={`${CONTROL} w-36`}
        />
        {/* The requirement read from their words, where it says something the words do not. */}
        {guest.dietary &&
        guest.dietary !== "other" &&
        dietaryLabel(guest.dietary as DietaryKey).toLowerCase() !== guest.dietaryRaw.trim().toLowerCase() ? (
          <span className="ml-2 text-xs text-slate">{dietaryLabel(guest.dietary as DietaryKey)}</span>
        ) : null}
        <input
          key={`main ${guest.entree}`}
          aria-label={`${name}’s main course`}
          defaultValue={guest.entree}
          placeholder="Main course"
          onBlur={(event) => {
            if (event.target.value !== guest.entree) onChange({ entree: event.target.value.trim() }, "a main course");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className={`${CONTROL} mt-1 block w-36`}
        />
      </td>
      <td className="px-3 py-1.5 max-sm:!order-1">
        <CardLabel>Table</CardLabel>
        <select aria-label={`${name}’s table`} disabled={evening} title={evening ? "Evening guests are not given a chair" : undefined} value={guest.assignedTableId ?? ""} onChange={(event) => onSeat(event.target.value === "" ? null : event.target.value)} className={CONTROL}>
          <option value="">No table</option>
          {tables.map((table) => (
            <option key={table.id} value={table.id} disabled={table.free <= 0 && table.id !== guest.assignedTableId}>
              {table.label}
              {table.id === guest.assignedTableId ? "" : ` — ${table.free > 0 ? `${table.free} free` : "full"}`}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-1.5 text-xs text-slate">{guest.tags.join(", ")}</td>
    </tr>
  );
}

function TagAdder({ onAdd }: { onAdd: (tag: string) => void }) {
  const [tag, setTag] = useState("");
  const add = () => {
    const clean = tag.trim();
    if (!clean) return;
    onAdd(clean);
    setTag("");
  };
  return (
    <span className="inline-flex items-center gap-1">
      <input
        aria-label="Tag to add to them"
        value={tag}
        onChange={(event) => setTag(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") add();
        }}
        placeholder="Add a tag"
        className={`${CONTROL} w-28`}
      />
      <Button onClick={add} disabled={!tag.trim()}>
        Add
      </Button>
    </span>
  );
}

/** A tick beside a Yes, drawn as the reply is given and still there after. */
function ReplyTick({ status }: { status: RsvpStatus }) {
  const was = useRef(status);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    setFresh(was.current !== "confirmed" && status === "confirmed");
    was.current = status;
  }, [status]);
  if (status !== "confirmed") return null;
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-ok">
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" className={fresh ? "animate-tick-draw motion-reduce:animate-none" : ""} />
    </svg>
  );
}
