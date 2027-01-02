"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { PartnerCounts } from "@/components/partners/PartnerCounts";
import type { Counts } from "@/lib/partners/counts";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { EYEBROW } from "@/components/ui/eyebrow";
import { extract } from "@/lib/library/items";
import type { LibraryListing } from "@/lib/library/store";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { liveOrigin } from "@/lib/moved";
import { reportError } from "@/lib/sentry/report";
import { TABLE_KINDS, TABLE_KIND_NAMES, tooMany, venuePageSchema, type VenuePage, type VenueSetup } from "@/lib/venues/page";

// Seating measures its canvas before it can draw, so only in the browser, and only when asked for.
const VenueRoomEditor = dynamic(() => import("@/components/business/VenueRoomEditor"), { ssr: false });

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";
const EMPTY: VenuePage = { name: "", maxGuests: null, stock: [], layouts: [] };

type Row = VenuePage["stock"][number];

/** What is typed and not yet published, kept for this tab: drawing the room means leaving this page. */
const UNSAVED = "knotwork.venue.unsaved";
/** Only onto the version of the page it was typed over, so it never puts back an older one. */
function unsavedOver(savedAt: string | null): VenuePage | null {
  const held = JSON.parse(sessionStorage.getItem(UNSAVED) ?? "null") as { savedAt: string | null; draft: VenuePage } | null;
  return held && held.savedAt === savedAt ? held.draft : null;
}

/** A request and its answer. One that never arrives reads as a failed one, so each caller says so. */
async function ask<Body>(url: string, init?: RequestInit): Promise<{ ok: boolean; body: (Body & { error?: string }) | null }> {
  try {
    const response = await fetch(url, init);
    return { ok: response.ok, body: (await response.json().catch(() => null)) as (Body & { error?: string }) | null };
  } catch (cause) {
    reportError(cause, "saving a venue page");
    return { ok: false, body: null };
  }
}

/** The first "Layout n" no layout has, so couples never see two the same. */
function nextName(layouts: VenuePage["layouts"]): string {
  let n = 1;
  while (layouts.some((layout) => layout.name === `Layout ${n}`)) n++;
  return `Layout ${n}`;
}

/**
 * For a venue: the page couples can open, with layouts and table setups kept in
 * the library. On the couple's side it can also take them from the wedding on
 * the device; the business side (`onBusiness`) has no wedding.
 */
export function VenuePageEditor({
  rooms,
  tables = [],
  onBusiness = false,
  onDrawing,
}: {
  rooms: LibraryListing[];
  tables?: LibraryListing[];
  onBusiness?: boolean;
  /** Told when a room opens in Seating and when it closes, so what is around this can make way. */
  onDrawing?: (drawing: boolean) => void;
}) {
  const confirm = useConfirm();
  const [draft, setDraft] = useState<VenuePage | null>(null);
  const [token, setToken] = useState<string | null>(null);
  // When the page this draft was read from, or last saved as, was saved.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Publishing and taking down wait for each other, so what is shown is what is live.
  const [busy, setBusy] = useState(false);
  // Which layout is open in Seating, on the business side. One past the last is a new one.
  const [editing, setEditing] = useState<number | null>(null);
  const draw = (index: number | null) => {
    setEditing(index);
    onDrawing?.(index !== null);
  };
  // The room drawn in Seating on this account, ready to add without keeping it in the library first.
  const raw = useKnotworkStore((s) => s.raw);
  const drawn = (onBusiness ? null : extract("room", raw)) as VenuePage["layouts"][number]["room"] | null;

  const laid = (onBusiness ? null : extract("tables", raw) as { setups: VenueSetup[] } | null)?.setups ?? [];

  useEffect(() => {
    void (async () => {
      const { ok, body } = await ask<{ page?: { token: string; content: VenuePage; hidden: boolean; updated_at: string } | null; counts?: Counts }>("/api/venues");
      if (!ok || !body) return setNotice(body?.error ?? "Your venue page could not be loaded.");
      setCounts(body.counts ?? null);
      if (!body.page) return setDraft(unsavedOver(null) ?? EMPTY);
      setToken(body.page.token);
      setSavedAt(body.page.updated_at);
      setHidden(body.page.hidden);
      const held = venuePageSchema.safeParse(body.page.content);
      if (!held.success) return setNotice("Your saved venue page cannot be read. Take it down to start again.");
      setDraft(unsavedOver(body.page.updated_at) ?? held.data);
    })();
  }, []);

  useEffect(() => {
    if (draft) sessionStorage.setItem(UNSAVED, JSON.stringify({ savedAt, draft }));
  }, [draft, savedAt]);

  const takeDown = async () => {
    const ok = await confirm({ title: "Take your venue page down?", body: <p>The link stops working for good: publishing again makes a new one. To keep the link, hide the page instead.</p>, action: "Take it down", tone: "danger" });
    if (!ok) return;
    setBusy(true);
    const { ok: removed } = await ask("/api/venues", { method: "DELETE" });
    setBusy(false);
    if (!removed) return setNotice("It could not be taken down.");
    setToken(null);
    setSavedAt(null);
    setHidden(false);
    setDraft((now) => now ?? EMPTY);
    setNotice("Taken down.");
  };

  const hide = async (next: boolean) => {
    setBusy(true);
    const { ok, body } = await ask("/api/venues", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ hidden: next }) });
    setBusy(false);
    if (!ok) return setNotice(body?.error ?? (next ? "It could not be hidden." : "It could not be shown."));
    setHidden(next);
    setNotice(next ? "Hidden. The link is kept, and nobody can open the page until you show it." : "Showing. The same link works again.");
  };

  if (!draft) {
    if (!notice) return null;
    return (
      <div className="mt-10 grid justify-items-start gap-2 text-sm text-danger">
        <p>{notice}</p>
        {token ? (
          <Button tone="danger" disabled={busy} onClick={() => void takeDown()}>
            Take it down
          </Button>
        ) : null}
      </div>
    );
  }

  const change = (patch: Partial<VenuePage>) => setDraft({ ...draft, ...patch });
  const row = (index: number, patch: Partial<Row>) => change({ stock: draft.stock.map((held, i) => (i === index ? { ...held, ...patch } : held)) });

  const addLayout = async (id: string) => {
    const item = rooms.find((room) => room.id === id);
    if (!item) return;
    // Drawing waits for it: both would take the same place in the list.
    setBusy(true);
    const { ok, body } = await ask<{ content?: VenuePage["layouts"][number]["room"] }>(`/api/library/${item.id}`);
    setBusy(false);
    if (!ok || !body?.content) return setNotice(body?.error ?? "That room could not be loaded.");
    const room = body.content;
    // Onto the draft as it is now: typing goes on while the room loads.
    setDraft((now) => now && { ...now, layouts: [...now.layouts, { name: item.name, room }] });
  };

  // One of each name: adding a name again replaces it, which is how a changed setup gets onto the page.
  const withSetups = (held: VenuePage, more: VenueSetup[]): VenuePage => ({
    ...held,
    setups: [...new Map([...(held.setups ?? []), ...more].map((setup) => [setup.name, setup])).values()],
  });
  const onPage = draft.setups ?? [];
  const toAdd = onPage.length < 6 ? laid.filter((setup) => !onPage.some((own) => own.name === setup.name)) : [];

  const addKeptSetups = async (id: string) => {
    const { ok, body } = await ask<{ content?: { setups: VenueSetup[] } }>(`/api/library/${id}`);
    if (!ok || !body?.content) return setNotice(body?.error ?? "Those table setups could not be loaded.");
    const { setups } = body.content;
    // Past six, publishing says a page holds no more.
    setDraft((now) => now && withSetups(now, setups));
  };

  const publish = async () => {
    const wrong = venuePageSchema.safeParse(draft).error?.issues[0];
    if (wrong) return setNotice(wrong.message);
    setBusy(true);
    const { ok, body } = await ask<{ token?: string; hidden?: boolean; updated_at?: string }>("/api/venues", { method: "PUT", headers: { "content-type": "application/json", ...(savedAt ? { "if-match": savedAt } : {}) }, body: JSON.stringify(draft) });
    setBusy(false);
    if (!ok || !body?.token) return setNotice(body?.error ?? "It could not be published.");
    setToken(body.token);
    setSavedAt(body.updated_at ?? null);
    // From the row, not this tab: it may have been hidden or taken down elsewhere since.
    setHidden(body.hidden === true);
    setNotice(body.hidden ? "Saved. The page is still hidden." : "Published. Anyone with the link sees it as it is now.");
  };


  const url = token ? `${liveOrigin()}/venue/${token}` : "";

  if (editing !== null) {
    const name = draft.layouts[editing]?.name ?? nextName(draft.layouts);
    return (
      <VenueRoomEditor
        name={name}
        room={draft.layouts[editing]?.room}
        // Into what is typed, so it is kept with it and published the same way.
        onChange={(room) =>
          setDraft((now) => {
            if (!now) return now;
            const layouts = [...now.layouts];
            layouts[editing] = { name: layouts[editing]?.name ?? name, room };
            return { ...now, layouts };
          })
        }
        onDone={() => draw(null)}
      />
    );
  }

  return (
    <section aria-labelledby="venue-title" className="mt-10">
      <h2 id="venue-title" className={`mb-1 text-slate ${EYEBROW}`}>
        Your venue page
      </h2>
      <p className="mb-3 max-w-2xl text-sm text-slate">
        Say what tables you have and, if you like, suggest layouts. Anyone with the link can see the page, and the names typed on its tables, areas, table setups and the things on them show as typed, so check them for anybody’s name.
      </p>
      <div className="grid gap-3 rounded-lg border border-charcoal/10 bg-parchment p-4 text-sm text-charcoal">
        <label className="grid gap-1">
          Venue name
          <input className={CONTROL} value={draft.name} maxLength={120} onChange={(event) => change({ name: event.target.value })} />
        </label>
        <label className="grid gap-1">
          Most guests seated
          <input type="number" min={1} className={`${CONTROL} w-32`} value={draft.maxGuests ?? ""} onChange={(event) => change({ maxGuests: event.target.value ? Number(event.target.value) : null })} />
        </label>
        <label className="grid gap-1">
          Email for couples (optional)
          <input type="email" className={CONTROL} value={draft.email ?? ""} maxLength={200} onChange={(event) => change({ email: event.target.value || undefined })} />
        </label>
        <label className="grid gap-1">
          Phone for couples (optional)
          <input type="tel" className={CONTROL} value={draft.phone ?? ""} maxLength={40} onChange={(event) => change({ phone: event.target.value || undefined })} />
        </label>

        {draft.stock.map((held, index) => (
          <div key={index} role="group" aria-label={`Table size ${index + 1}`} className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1">
              Shape
              <select className={CONTROL} value={held.type} onChange={(event) => row(index, { type: event.target.value as Row["type"] })}>
                {TABLE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {TABLE_KIND_NAMES[kind]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Size
              <input className={`${CONTROL} w-36`} placeholder="1.5 m" maxLength={40} value={held.size} onChange={(event) => row(index, { size: event.target.value })} />
            </label>
            <label className="grid gap-1">
              Seats
              <input type="number" min={1} max={40} className={`${CONTROL} w-20`} value={held.seats} onChange={(event) => row(index, { seats: Number(event.target.value) })} />
            </label>
            <label className="grid gap-1">
              How many
              <input type="number" min={1} max={500} className={`${CONTROL} w-20`} value={held.quantity} onChange={(event) => row(index, { quantity: Number(event.target.value) })} />
            </label>
            <Button onClick={() => change({ stock: draft.stock.filter((_, i) => i !== index) })}>Remove</Button>
          </div>
        ))}
        <span>
          <Button onClick={() => change({ stock: [...draft.stock, { type: "round", size: "", seats: 8, quantity: 10 }] })}>Add a table size</Button>
        </span>

        {draft.layouts.map((layout, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-48 flex-1 items-center gap-2">
              Layout
              <input className={`${CONTROL} flex-1`} value={layout.name} maxLength={120} onChange={(event) => change({ layouts: draft.layouts.map((held, i) => (i === index ? { ...held, name: event.target.value } : held)) })} />
            </label>
            {onBusiness ? <Button disabled={busy} onClick={() => draw(index)}>Edit the room</Button> : null}
            <Button onClick={() => change({ layouts: draft.layouts.filter((_, i) => i !== index) })}>Remove</Button>
            {tooMany(Object.values(layout.room.tables), draft.stock).map(({ kind, uses, has }) => (
              <p key={kind} className="w-full text-warn">
                {TABLE_KIND_NAMES[kind]} tables: this layout has {uses}, and you say you have {has}.
              </p>
            ))}
          </div>
        ))}
        {drawn && draft.layouts.length < 6 ? (
          <span>
            <Button onClick={() => change({ layouts: [...draft.layouts, { name: nextName(draft.layouts), room: drawn }] })}>Add the room drawn in Seating</Button>
          </span>
        ) : null}
        {onBusiness && draft.layouts.length < 6 ? (
          <span>
            <Button disabled={busy} onClick={() => draw(draft.layouts.length)}>Draw a new layout</Button>
          </span>
        ) : null}
        {rooms.length > 0 ? (
          <label className="grid gap-1">
            Add a layout from your kept rooms
            <select className={`${CONTROL} w-64`} value="" onChange={(event) => void addLayout(event.target.value)}>
              <option value="">Choose a room…</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {drawn || onBusiness ? null : (
          <p className="text-slate">
            To suggest a layout, <Link href="/seating" className="underline">draw your room in Seating</Link> on a computer, then add it here.
          </p>
        )}

        {onPage.map((setup, index) => (
          <div key={setup.name} className="flex flex-wrap items-center gap-2">
            <span className="min-w-48 flex-1">Table setup: {setup.name}</span>
            <Button aria-label={`Remove the table setup ${setup.name}`} onClick={() => change({ setups: onPage.filter((_, i) => i !== index) })}>
              Remove
            </Button>
          </div>
        ))}
        {toAdd.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {toAdd.map((setup) => (
              <Button key={setup.name} onClick={() => change(withSetups(draft, [setup]))}>
                Add the table setup “{setup.name}”
              </Button>
            ))}
          </div>
        ) : null}
        {tables.length > 0 ? (
          <label className="grid gap-1">
            Add table setups from your library
            <select className={`${CONTROL} w-64`} value="" onChange={(event) => void addKeptSetups(event.target.value)}>
              <option value="">Choose…</option>
              {tables.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button tone="primary" disabled={busy || !draft.name.trim()} onClick={() => void publish()}>
            {token ? "Update the page" : "Publish the page"}
          </Button>
          {token ? (
            <Button disabled={busy} onClick={() => void hide(!hidden)}>
              {hidden ? "Show the page" : "Hide the page"}
            </Button>
          ) : null}
          {token ? (
            <Button tone="danger" disabled={busy} onClick={() => void takeDown()}>
              Take it down
            </Button>
          ) : null}
        </div>
        {url ? (
          <label className="grid gap-1">
            {hidden ? "Link for couples (hidden just now)" : "Link for couples"}
            <input readOnly className={CONTROL} value={url} onFocus={(event) => event.target.select()} />
          </label>
        ) : null}
        {url && !hidden ? (
          <a href={`/venue/${token}`} target="_blank" rel="noopener" className="justify-self-start underline">
            See your page as couples do
          </a>
        ) : null}
        {url && !hidden ? (
          <a href={`/venue/${token}/card`} target="_blank" rel="noopener" className="justify-self-start underline">
            Print a card for show-rounds
          </a>
        ) : null}
        {url && counts ? <PartnerCounts counts={counts} use="layout used" /> : null}
        {notice ? <p role="status">{notice}</p> : null}
      </div>
    </section>
  );
}
