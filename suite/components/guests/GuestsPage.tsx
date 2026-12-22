"use client";

import { KeepItSafe } from "@/components/shell/KeepItSafe";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, FileSpreadsheet, FileUp, Plus, Trash2 } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { DIETARY_KEYS, dietaryLabel, type DietaryKey } from "@/lib/model/dietary";
import { sideLabel } from "@/lib/model/partners";
import { guestName, readGuests, readSeating } from "@/lib/model/slices";
import { useSelectFromAddress } from "@/components/shell/useSelectFromAddress";
import type { RsvpStatus, Side } from "@/lib/model/types";
import { addOneGuest, changeGuests, dropGuests, makePlace, placeGuests, seatGuests, type GuestChange, type GuestSlices, type NewPlace } from "@/lib/guests/edit";
import { placeOf, placesIn, type Place } from "@/lib/guests/places";
import { download } from "@/lib/data/file";
import { gather, guestRows, guestsCsv, NO_FILTER, replyProgress, shownRows, type GatherBy, type GuestRow, type ListFilter, type ListSort, type SortKey } from "@/lib/guests/list";
import { Button, Empty } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { Rolling } from "@/components/ui/Rolling";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { useGuestImport } from "@/components/shell/guestImportPanel";
import { ThankYous } from "./ThankYous";
import { RsvpButton, RsvpSetup } from "./RsvpSetup";
import { RsvpInbox } from "./RsvpInbox";
import { AddGuestDialog } from "./AddGuestDialog";
import { draftPlace, newKind, NewPlaceDialog, PlaceOptions } from "./PlaceFields";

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
  const [filter, setFilter] = useState<ListFilter>(NO_FILTER);
  const [gathered, setGathered] = useState<GatherBy | "">("");
  const [making, setMaking] = useState<{ start: NewPlace; ids: readonly string[] } | null>(null);
  // A link to one guest, group or family — the command palette's — opens the
  // list found to them. By id: a name is looked up here, never in the address.
  const findGuest = useCallback((id: string) => {
    const { doc } = useKnotworkStore.getState();
    const guest = readGuests(doc)[id];
    if (guest) setFilter({ ...NO_FILTER, text: guestName(guest) });
    else if (placesIn(readSeating(doc)).some((place) => place.id === id)) setFilter({ ...NO_FILTER, group: id });
  }, []);
  useSelectFromAddress(findGuest);
  const [sort, setSort] = useState<ListSort>({ key: "name", direction: "ascending" });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  const rows = useMemo(() => guestRows(doc), [doc]);
  const shown = useMemo(() => shownRows(rows, filter, sort), [rows, filter, sort]);
  const progress = useMemo(() => replyProgress(rows), [rows]);
  const places = useMemo(() => placesIn(readSeating(doc)), [doc]);
  const tables = useMemo(() => {
    const all = Object.values(readSeating(doc).tables);
    return all
      .map((table) => ({ id: table.id, label: table.label || "Unnamed table", free: table.capacity - table.assignedGuestIds.filter(Boolean).length }))
      .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  }, [doc]);

  if (status !== "ready") return <div className="mx-auto mt-10 h-40 max-w-7xl animate-pulse rounded-lg bg-stone" />;

  // Only what can be seen is acted on: a filter changed after ticking must not
  // leave hidden guests in the change.
  const chosenRows = shown.filter((row) => selected.has(row.guest.id));
  const chosen = chosenRows.map((row) => row.guest.id);
  const chosenTags = [...new Set(chosenRows.flatMap((row) => row.guest.tags))].sort();

  const change = (ids: readonly string[], what: GuestChange, label: string) => {
    const before = stored();
    const next = changeGuests(before, ids, what);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ...(next.seating === before.seating ? [] : [["seating", next.seating] as ["seating", unknown]])], { label });
  };
  /** How many of the ticked guests would need a chair they do not have yet. */
  const joining = (tableId: string) => chosenRows.filter((row) => row.guest.assignedTableId !== tableId).length;
  const seat = (ids: readonly string[], tableId: string | null) => {
    const next = seatGuests(stored(), ids, tableId);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "seating" });
  };
  const place = (ids: readonly string[], where: string | NewPlace) => {
    const { slices, id } = typeof where === "string" ? { slices: stored(), id: where } : makePlace(stored(), where);
    const next = placeGuests(slices, ids, id);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "groups and families" });
  };
  /** Into the place chosen, or first a name for the new one. */
  const choosePlace = (ids: readonly string[], value: string) => {
    const kind = newKind(value);
    if (!kind) return place(ids, value);
    const them = rows.filter((row) => ids.includes(row.guest.id)).map((row) => row.guest);
    const shared = (key: "subgroupId" | "groupId" | "lastName") => (them.every((guest) => guest[key] === them[0]![key]) ? (them[0]![key] ?? "") : "");
    setMaking({ ids, start: draftPlace(kind, (kind === "family" && shared("subgroupId")) || shared("groupId"), places, kind === "family" ? shared("lastName").trim() : "") });
  };
  const add = (who: Parameters<typeof addOneGuest>[1], tableId: string | null, where: string | NewPlace) => {
    const { slices, id } = typeof where === "string" ? { slices: stored(), id: where } : makePlace(stored(), where);
    const next = addOneGuest(slices, who, tableId, id);
    useKnotworkStore.getState().setSlices([["guests", next.guests], ["seating", next.seating]], { label: "adding a guest" });
    return id;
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
    setSelected(new Set());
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
        who={making?.ids.length === 1 ? (rows.find((row) => row.guest.id === making.ids[0])?.name ?? "this guest") : `${making?.ids.length ?? 0} guests`}
        places={places}
        onClose={() => setMaking(null)}
        onMake={(made) => {
          place(making!.ids, made);
          setMaking(null);
        }}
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
          <Button icon={FileSpreadsheet} disabled={rows.length === 0} onClick={() => download("guests.csv", guestsCsv(rows, doc), "text/csv")}>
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

      {rows.length === 0 ? (
        <div className="mt-10">
          <Empty>No guest list yet. Import one, or paste names in setup — everything else is built on it.</Empty>
        </div>
      ) : (
        <>
          <ReplyProgress progress={progress} />
          <div data-tour="guests.filters" role="search" className="mt-6 flex flex-wrap items-end gap-3">
            <Labelled label="Find">
              <input
                type="search"
                value={filter.text}
                onChange={(event) => setFilter({ ...filter, text: event.target.value })}
                placeholder="Name, family, table, food or tag"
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
              <Labelled label="Group or family">
                <select value={filter.group} onChange={(event) => setFilter({ ...filter, group: event.target.value })} className={CONTROL}>
                  <option value="all">Any</option>
                  <option value="none">In none</option>
                  <PlaceOptions places={places} makes={false} />
                </select>
              </Labelled>
            ) : null}
            {places.length > 0 ? (
              <Labelled label="Gather by">
                <select value={gathered} onChange={(event) => setGathered(event.target.value as GatherBy | "")} className={CONTROL}>
                  <option value="">Nothing, one list</option>
                  <option value="family">Family</option>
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

          {chosen.length > 0 ? (
            <div role="group" aria-label="Change the ticked guests" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-gold/60 bg-gold/10 px-4 py-2 text-sm">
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
              <select aria-label="Put them in a group or family" value="-" onChange={(event) => choosePlace(chosen, event.target.value)} className={CONTROL}>
                <option value="-" disabled>
                  Group or family…
                </option>
                <option value="">None</option>
                <PlaceOptions places={places} />
              </select>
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

          <div data-tour="guests.list" className="mt-4 overflow-x-auto rounded-lg border border-charcoal/10">
            <table className="w-full text-left text-sm">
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
                  <SortHeader label="Name" by="name" sort={sort} onSort={setSort} />
                  <th scope="col" className="px-3 py-2 font-normal" title="What the place cards and plans call them, when it is not their name">
                    Known as
                  </th>
                  <SortHeader label="Reply" by="reply" sort={sort} onSort={setSort} />
                  <SortHeader label="Side" by="side" sort={sort} onSort={setSort} />
                  <SortHeader label="Group or family" by="group" sort={sort} onSort={setSort} />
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
                const name = section.name || (gathered === "family" ? "No family" : "No group");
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
                        <th scope="rowgroup" colSpan={8} className="px-3 py-2 text-left font-normal">
                          <span className="inline-flex items-center gap-2">
                            <Swatch colour={places.find((p) => p.id === section.id)?.colour} />
                            <span className="font-display text-base text-charcoal">{name}</span>
                            <span className="text-xs text-slate">
                              {ids.length === 1 ? "1 guest" : `${ids.length} guests`} · {section.replied} of {section.asked} replied
                            </span>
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
                        tables={tables}
                        places={places}
                        onChange={(what, label) => change([row.guest.id], what, label)}
                        onSeat={(tableId) => seat([row.guest.id], tableId)}
                        onPlace={(value) => choosePlace([row.guest.id], value)}
                      />
                    ))}
                  </tbody>
                );
              })}
            </table>
            {shown.length === 0 ? <p className="px-4 py-6 text-sm text-slate">Nobody on the list matches.</p> : null}
          </div>
          <ThankYous />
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
  tables,
  places,
  onChange,
  onSeat,
  onPlace,
}: {
  row: GuestRow;
  ticked: boolean;
  onTick: () => void;
  sides: Array<{ value: Side; label: string }>;
  tables: Array<{ id: string; label: string; free: number }>;
  onChange: (what: GuestChange, label: string) => void;
  onSeat: (tableId: string | null) => void;
  places: Place[];
  onPlace: (value: string) => void;
}) {
  const { guest, name } = row;
  const at = placeOf(guest, places);
  return (
    <tr data-charis={`guest:${guest.id}`} className={`border-t border-charcoal/10 ${ticked ? "bg-gold/10" : ""}`}>
      <td className="px-3 py-1.5">
        <input type="checkbox" aria-label={`Tick ${name}`} checked={ticked} onChange={onTick} />
      </td>
      <th scope="row" className="px-3 py-1.5 font-normal text-charcoal">
        {name}
        {row.plusOne ? <span className="block text-xs text-slate">{row.plusOne}</span> : null}
      </th>
      <td className="px-3 py-1.5">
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
      <td className="px-3 py-1.5">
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
      </td>
      <td className="px-3 py-1.5">
        <select aria-label={`${name}’s side`} value={guest.side} onChange={(event) => onChange({ side: event.target.value as Side }, "a side")} className={CONTROL}>
          {sides.map((side) => (
            <option key={side.value} value={side.value}>
              {side.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-1.5">
        <span className="flex items-center gap-2">
          <Swatch colour={places.find((place) => place.id === at)?.colour} />
          <select aria-label={`${name}’s group or family`} value={at} onChange={(event) => onPlace(event.target.value)} className={`${CONTROL} w-40`}>
            <option value="">None</option>
            <PlaceOptions places={places} />
          </select>
        </span>
      </td>
      <td className="px-3 py-1.5">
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
      </td>
      <td className="px-3 py-1.5">
        <select aria-label={`${name}’s table`} value={guest.assignedTableId ?? ""} onChange={(event) => onSeat(event.target.value === "" ? null : event.target.value)} className={CONTROL}>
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
