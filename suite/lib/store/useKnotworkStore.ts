import { unseatEvening } from "@/lib/rsvp/unseat";
import { delMany as idbDelMany, get as idbGet } from "idb-keyval";
import { device, saveSettled } from "./device";
import { dropSpares, heldSpares, keepSpare, landedKey, readSpares, takeSpare, type Spare } from "./spare";
import { promoteSources } from "@/lib/model/promote";
import { carried } from "./unhistoried";
import { migrateLegacyKeys } from "./migrateKeys";
import { create } from "zustand";
import {
  emptyKnotwork,
  mergeSlice,
  migrate,
  type SliceName,
  type Knotwork,
  SLICE_NAMES,
} from "@jfrusher/knotwork";
import {
  fetchCloudDocument,
  fetchWeddings,
  LINK_KEY,
  pushDocument,
  readLink,
  writeLink,
  type CloudLink,
  type PushResult,
} from "@/lib/documents/cloudSync";
import type { WeddingListing } from "@/lib/accounts/handlers";
import { EXAMPLE_MARK, fingerprintParts, isExampleWedding, mergeCloudDocument, partFingerprint, settleSeats, type Agreed, type PartConflict } from "@/lib/documents/mergeCloudDocument";
import { partsOf, withPart } from "@/lib/documents/parts";
import { publishDay, readTimeline } from "@/lib/model/slices";
import { syncAssets } from "@/lib/documents/assets";
import { isPassing } from "@/lib/documents/refusal";
import { hasContent, summarise } from "@/lib/model/content";
import { useCopies } from "./copies";
import { useWeddings } from "./weddings";
import { isAside, OPEN_KEY, putAside, readOpenChoice } from "./openWedding";
import { noteEdit, noteUndo } from "@/lib/tally/tracker";
import { reportError, reportProblem } from "@/lib/sentry/report";

/**
 * The one store the whole suite reads.
 *
 * Its shape is the Knotwork envelope — `event`, `guests`, `seating`, `day`,
 * `crew`, `stationery` — rather than a flat bag of guests and tables, because
 * that envelope already exists, is validated by zod, and encodes the rule the
 * four apps were built around: one owner per slice, and every other key copied
 * byte-for-byte. A flat model would have to invent a fifth version of what a
 * guest is, and would drop any key belonging to a tool not yet written.
 *
 * Two copies of the document are held on purpose:
 *
 * - `raw` is what was stored, untouched. Every write goes through `mergeSlice`
 *   on `raw`, so a wrong schema can at worst refuse a read — it can never
 *   destroy a write.
 * - `doc` is `raw` parsed, for reading. Parsed once per mutation rather than
 *   once per render, because zod over a 100 KB document is not free.
 */

/** IndexedDB, via idb-keyval — the same engine the four tools already use. */
export const STORAGE_KEY = "knotwork.document";

/**
 * Trailing delay before a local write is pushed to the cloud. Bursts of edits
 * become one request. The local write itself is never delayed — see `persist`.
 */
const CLOUD_PUSH_DELAY_MS = 250;

/** How long after a save that did not get through before it is sent again. A busy server asks for a minute. */
const CLOUD_RETRY_MS = 60_000;
/** Then a refused font or picture waits for the next sync that asks: one too big never gets there. */
const ASSET_RETRIES = 5;

export type StoreStatus = "idle" | "loading" | "ready" | "error";

/** How deep undo goes. Fifty documents of a wedding is a few megabytes at most. */
const HISTORY_LIMIT = 50;

/**
 * Two edits carrying the same label within this window become one undo step.
 *
 * Without it, typing "Table 7" into a name field is seven separate undos, and
 * dragging a table across the room is one per frame.
 */
const COALESCE_MS = 700;

export interface HistoryEntry {
  raw: Record<string, unknown>;
  /** What the user did, for the undo tooltip. Also the coalescing key. */
  label: string;
  at: number;
}

export interface WriteOptions {
  /** Shown as "Undo <label>". Edits sharing a label coalesce while typing. */
  label?: string;
  /**
   * Keep this change out of the undo stack entirely. For writes the user did
   * not make — reconciling a restored document, republishing the resolved day.
   */
  silent?: boolean;
  /**
   * The account's copy, or a merge with it, taking the place of this one:
   * silent, and not pushed back by the write itself. The caller pushes only
   * what the account does not hold.
   */
  fromCloud?: boolean;
}

export interface KnotworkState {
  status: StoreStatus;
  /** Set when the stored bytes could not be read. Writes are refused while it is. */
  error: string | null;
  /**
   * Set when the last write to this device failed — a full disk, a browser
   * that stopped allowing storage — and cleared by the next one that lands.
   * Kept apart from `error`: that one means the wedding could not be read and
   * every write is refused; this one means the edit on screen is not stored.
   */
  saveError: string | null;
  /** ISO time of the last successful write. Drives the "saved 13:42" notice. */
  savedAt: string | null;
  /** The stored document, exactly as stored. Never the parsed one. */
  raw: Record<string, unknown>;
  /** The stored document, parsed. Read from this. */
  doc: Knotwork;

  /** Whole documents, oldest first. Undo pops the last. */
  past: HistoryEntry[];
  future: HistoryEntry[];
  /** Counts the person's own edits: not undo, redo, a restore or the cloud's copy. Nudges watch it. */
  edits: number;

  /** Read the document from IndexedDB. Safe to call more than once. */
  hydrate: () => Promise<void>;
  /** Publish one slice. Every other key survives untouched. */
  setSlice: (slice: SliceName, value: unknown, options?: WriteOptions) => void;
  /**
   * Publish several slices as one change. Editing the timeline also republishes
   * the resolved day, and the two must never be separately observable — a
   * render between them would show a day that disagrees with the blocks it came
   * from.
   */
  setSlices: (entries: Array<[SliceName, unknown]>, options?: WriteOptions) => void;
  /** Replace the whole document — a JSON restore, or a fresh start. */
  replaceDocument: (next: unknown, options?: WriteOptions) => void;
  undo: () => void;
  redo: () => void;

  /**
   * `"disabled"` until `startCloudSync()` runs (accounts configured and the
   * caller has a wedding) — every other state is only reachable after that.
   */
  cloudStatus: "disabled" | "idle" | "syncing" | "queued" | "conflict" | "choosing" | "error";
  cloudError: string | null;
  /** A font or picture on this device that the account refused at the last try. */
  assetsUnsent: boolean;
  /**
   * The start never reached the account, so the two have not been compared.
   * Until they are, a push would be this device's side overwriting unseen work.
   */
  cloudUnstarted: boolean;
  /**
   * This page is done with its wedding, and nothing more is sent, fetched or
   * moved on from. "leaving": the account is, and its copy here is being
   * removed. "aside": another wedding is open on this device, and what is
   * typed here is kept with this one's own copy. Not in `cloudStatus`, which
   * the answer to a save already out writes.
   */
  away: false | "leaving" | "aside";
  /** The wedding this device had open when this page read its copy: whose it is, until a start says so in `weddingId`. */
  readAs: string | null;
  /** The version this device last confirmed the cloud holds, or null before the first sync. */
  cloudVersion: number | null;
  /** Fingerprint of each part as last agreed with the server — the merge baseline. See `lib/documents/parts`. */
  cloudAgreed: Agreed;
  /** Parts changed on both sides since the last agreement. Surfaced, never auto-merged. */
  cloudConflicts: PartConflict[];
  /**
   * The account wedding this device's document is synced with, once settled.
   * Also asset sync's Storage path. Stored with `cloudVersion` and
   * `cloudAgreed` as the link — see `CloudLink`.
   */
  weddingId: string | null;
  /**
   * While `choosing`: the account's wedding, held until the person picks
   * between it and the different one on this device. Nothing syncs meanwhile.
   */
  cloudChoice: { weddingId: string; version: number; document: Record<string, unknown> } | null;

  /** Called once, after local hydration. Decides how this device and the account's wedding meet. */
  startCloudSync: () => Promise<void>;
  /** Settle `choosing`: keep one wedding, and keep the other as a copy on this device. */
  chooseWedding: (keep: "device" | "account") => Promise<void>;
  /** Push the current document now. Called after every local write, and on reconnect for the queue. */
  syncToCloud: () => Promise<void>;
  /** Pull the server's current document and merge it in, part by part. Called on an interval and on focus. */
  pullFromCloud: () => Promise<void>;
  /** Settle these parts' conflicts the same way: take the server's values, or keep the local ones. */
  resolveConflicts: (keys: readonly string[], choice: "theirs" | "mine") => void;
}

/** The day as published from a document's own timeline and event. */
function dayOf(raw: Record<string, unknown>): Record<string, unknown> {
  const doc = migrate(raw);
  return publishDay(doc, readTimeline(doc));
}

function freshDoc(): { raw: Record<string, unknown>; doc: Knotwork } {
  const doc = emptyKnotwork();
  return { raw: doc as unknown as Record<string, unknown>, doc };
}

export const useKnotworkStore = create<KnotworkState>()((set, get) => ({
  status: "idle",
  error: null,
  saveError: null,
  savedAt: null,
  ...freshDoc(),

  hydrate: async () => {
    if (get().status !== "idle") return;
    set({ status: "loading" });

    // Data written when the app was briefly called something else lives under
    // the old keys, and is moved before the first read or this opens empty.
    //
    // Deliberately outside the read's own try: a rename is housekeeping, and a
    // failure here must not put the store into its "cannot read the document"
    // state and refuse every write. Worst case the old copy stays where it is
    // and the app opens on whatever the current key holds.
    try {
      await migrateLegacyKeys();
    } catch {
      // Nothing to tell the user. The read below is what actually matters.
    }

    let stored: unknown;
    let spares: Array<[string, Spare]>;
    let agreedAt = -1;
    try {
      // Before the wedding: a change whose spare is gone by now is in what is read next.
      const left = await sparesLeft();
      const [document, link, open] = await Promise.all([idbGet(STORAGE_KEY, device), readLink(), readOpenChoice()]);
      stored = document;
      agreedAt = link?.version ?? -1;
      set({ readAs: link?.weddingId ?? open });
      spares = await sparesOf(left, link?.weddingId ?? open, link ? undefined : stored);
    } catch (cause) {
      reportError(cause, "reading this device's storage");
      set({ status: "error", error: `Local storage could not be read: ${message(cause)}` });
      return;
    }

    if (stored === undefined && spares.length === 0) {
      landed = onDevice = get().raw;
      set({ status: "ready", error: null, past: [], future: [] });
      return;
    }

    // Through the same door as a restore, so a wedding saved before the stale
    // `sources.tableaux` copy was dropped sheds it on its next save.
    const raw = promoteSources(asRecord(stored ?? get().raw)).raw;
    landed = onDevice = asRecord(stored ?? get().raw);
    try {
      // A load is where history begins; there is nothing before it to undo to.
      set({ status: "ready", error: null, raw, doc: migrate(raw), past: [], future: [] });
      if (spares.length > 0) finish(spares, agreedAt);
    } catch (cause) {
      reportError(cause, "reading the saved wedding");
      // A backup restored over it replaces these too.
      for (const [key] of spares) takeSpare(key);
      // The bytes stay exactly where they are. Refusing to read is recoverable;
      // writing over an unreadable document is not.
      set({
        status: "error",
        error: `The saved wedding could not be read: ${message(cause)}`,
        raw,
      });
    }
  },

  past: [],
  future: [],
  edits: 0,

  setSlice: (slice, value, options) => get().setSlices([[slice, value]], options),

  setSlices: (entries, options = {}) => {
    const state = get();
    // Refused while the stored document is unreadable. Writing over bytes we
    // could not parse is the one unrecoverable outcome.
    if (state.status !== "ready") return;
    const written = entries.reduce<Record<string, unknown>>(
      (acc, [slice, value]) => mergeSlice(acc, slice, value),
      state.raw,
    );
    // Only these three can leave an evening guest holding a chair.
    const raw = entries.some(([slice]) => slice === "guests" || slice === "rsvp" || slice === "seating") ? unseatEvening(written) : written;
    if (!options.silent && !options.fromCloud && !isExampleWedding(state.raw)) noteEdit(entries.map(([slice]) => slice), state.raw, raw);
    set({
      raw,
      doc: migrate(raw),
      ...(options.silent
        ? {}
        : {
            past: pushHistory(state.past, state.raw, options.label ?? "change"),
            edits: state.edits + 1,
            // A new edit after an undo abandons the redo branch. Keeping it
            // would let redo replay changes that never followed this state.
            future: [],
          }),
    });
    persist(raw);
  },

  replaceDocument: (next, options = {}) => {
    const state = get();
    const silent = options.silent || options.fromCloud;
    // A collected document keeps each tool's export under `sources` and leaves
    // the slices empty. Both shapes are valid and both are called
    // `.knotwork.json`, so accepting either here is the difference between a
    // restore that works and one that reports success over an empty app.
    const raw = promoteSources(asRecord(next)).raw;
    set({
      status: "ready",
      error: null,
      raw,
      doc: migrate(raw),
      // A restore is undoable: opening the wrong file should not cost the work.
      // Adopting the cloud's copy is `silent`, though — the user did not make
      // that change, and offering to undo it would offer to overwrite the
      // cloud with the document it just replaced.
      past: options.fromCloud
        ? rebase(state.past, state.raw, raw)
        : silent
        ? state.past
        : state.status === "ready"
          ? pushHistory(state.past, state.raw, options.label ?? "restore")
          : [],
      future: options.fromCloud ? rebase(state.future, state.raw, raw) : silent ? state.future : [],
    });
    // With the stored wedding never read, there is nothing to tell its changes by: a restore replaces it.
    persist(raw, !options.fromCloud, state.status !== "ready");
  },

  undo: () => {
    const state = get();
    const previous = state.past[state.past.length - 1];
    if (!previous) return;
    try {
      const raw = carried(state.raw, previous.raw);
      const doc = migrate(raw);
      if (!isExampleWedding(state.raw)) noteUndo();
      set({
        raw,
        doc,
        past: state.past.slice(0, -1),
        future: [...state.future, { raw: state.raw, label: previous.label, at: Date.now() }],
      });
      persist(raw);
    } catch {
      // A history entry that no longer parses is dropped rather than restored.
      // It can only happen if a schema changed under a live session, and the
      // alternative is putting the store into its unreadable state by hand.
      set({ past: state.past.slice(0, -1) });
    }
  },

  redo: () => {
    const state = get();
    const next = state.future[state.future.length - 1];
    if (!next) return;
    try {
      const raw = carried(state.raw, next.raw);
      set({
        raw,
        doc: migrate(raw),
        past: pushHistory(state.past, state.raw, next.label),
        future: state.future.slice(0, -1),
      });
      persist(raw);
    } catch {
      set({ future: state.future.slice(0, -1) });
    }
  },

  cloudStatus: "disabled",
  cloudError: null,
  assetsUnsent: false,
  cloudUnstarted: false,
  away: false,
  readAs: null,
  cloudVersion: null,
  cloudAgreed: {},
  cloudConflicts: [],
  weddingId: null,
  cloudChoice: null,

  startCloudSync: async () => {
    // A document this device could not read is never synced over: adopting
    // the account's copy would write over the bytes `hydrate` refused to touch.
    if (get().status !== "ready" || get().away) return;
    set({ cloudStatus: "syncing" });
    const began = get().raw;
    const [listed, link, chosen] = await Promise.all([fetchWeddings(), readLink(), readOpenChoice()]);
    if (get().away) return;
    // Another tab may have moved the device's link to a different wedding than the one on this page.
    const mine = get().weddingId;
    if (!listed.ok) {
      set({ cloudUnstarted: listed.reason === "unreachable" });
      if (listed.reason === "unreachable" && link && (mine === null || mine === link.weddingId)) {
        // Out of reach, but a wedding this device knows. Keep measuring
        // against what the two last agreed, so the push on reconnect merges
        // instead of conflicting over every slice.
        set({
          cloudStatus: "error",
          cloudError: "The cloud could not be reached.",
          weddingId: link.weddingId,
          cloudVersion: link.version,
          cloudAgreed: link.agreed,
        });
        return;
      }
      // "unavailable" covers "accounts not configured" and "signed out" —
      // either way cloud sync does not start, and local-only behaviour
      // continues exactly as it already does.
      set({ cloudStatus: listed.reason === "unreachable" ? "error" : "disabled" });
      return;
    }
    useWeddings.getState().listed(listed.weddings);

    const target = weddingToOpen(listed.weddings, chosen, link);
    // This device holds a wedding the account is no longer on (the couple removed
    // their planner). It is not this device's own work, so it must never be
    // offered to another wedding, nor stay on the screen: `/open` puts it aside
    // and loads the next one, or none when there is no next one ("none" is no wedding's id).
    // Nor is one wedding's page ever synced with another: both this page's and the device's are
    // checked, since a save in another tab puts that tab's document on this page.
    const gone = [mine, link?.weddingId].some((held) => held && !listed.weddings.some((w) => w.weddingId === held));
    const moved = mine !== null && target !== null && target !== mine;
    if (moved || gone) {
      window.location.assign(target === null ? "/open/none?next=/weddings" : `/open/${target}`);
      return;
    }
    // No wedding yet, or a planner with several and none of them open here:
    // the switcher offers them, and opening one starts this again.
    if (target === null) {
      set({ cloudStatus: "disabled", cloudUnstarted: false });
      return;
    }
    // Put aside when another account signed in: it may hold edits the account's copy lacks, so it is merged, not passed over.
    if (link === null && !hasContent(summarise(get().raw)) && (await isAside(target))) {
      if (get().away) return;
      window.location.assign(`/open/${target}`);
      return;
    }

    const result = await fetchCloudDocument(target);
    set({ cloudUnstarted: !result.ok && result.reason === "unreachable" });
    if (!result.ok) {
      set({ cloudStatus: result.reason === "unreachable" ? "error" : "disabled" });
      return;
    }

    // Another tab may have opened a different wedding while this one was fetched, and put it on this page.
    const now = await readOpenChoice();
    if (get().away) return;
    if (now !== null && now !== chosen) {
      window.location.assign(`/open/${now}`);
      return;
    }

    const local = get().raw;
    const account = asRecord(result.document);
    // Nothing is replaced silently when both sides have work in them.
    // A client's wedding is someone else's plans: this device's own work is
    // never pushed into it unasked, even while it is still empty.
    const someoneElses = listed.weddings.find((w) => w.weddingId === result.weddingId)?.role !== "partner";
    const unlinked = link?.weddingId !== result.weddingId;
    // Nothing was here when this began, so what is here now was typed while the account's wedding
    // was opening: changes to that wedding, not a second one to choose between. Nor is the account
    // already holding this very document, as after a first save whose answer was lost.
    const typedSince = link === null && !hasContent(summarise(began)) && !isExampleWedding(local);
    const agreed = !unlinked ? link!.agreed : typedSince ? fingerprintParts(began) : sameParts(local, account) ? fingerprintParts(account) : null;
    if (someoneElses && !agreed && hasContent(summarise(local)) && !hasContent(summarise(account))) {
      set({
        cloudStatus: "choosing",
        cloudChoice: { weddingId: result.weddingId, version: result.version, document: account },
      });
      return;
    }
    if (!hasContent(summarise(account))) {
      set({ weddingId: result.weddingId });
      if (hasContent(summarise(local))) {
        applyCloudResult(await pushDocument(result.weddingId, local, result.version), local);
        // Something was announced while that was out, such as this account being taken off the wedding.
        if (pullAfterPush) {
          pullAfterPush = false;
          // Once this start is over: asked during a retried one, it would only be handed that same start.
          void Promise.resolve(starting).then(() => get().pullFromCloud());
        }
      } else {
        agreeOn(local, result.version);
      }
    } else if (!hasContent(summarise(local))) {
      get().replaceDocument(account, { fromCloud: true });
      set({ weddingId: result.weddingId });
      agreeOn(account, result.version);
    } else if (agreed) {
      // The same wedding: what changed here while the account was out of
      // reach, merged with what changed there, exactly as a poll would.
      const merged = mergeCloudDocument(local, account, agreed, dayOf);
      if (merged.adopted || merged.conflicts.length > 0) get().replaceDocument(merged.raw, { fromCloud: true });
      set({
        weddingId: result.weddingId,
        cloudStatus: merged.conflicts.length > 0 ? "conflict" : "idle",
        cloudVersion: result.version,
        cloudAgreed: merged.agreed,
        cloudConflicts: merged.conflicts,
        cloudError: null,
      });
      if (merged.conflicts.length === 0 && !sameParts(merged.raw, account)) await get().syncToCloud();
    } else {
      set({
        cloudStatus: "choosing",
        cloudChoice: { weddingId: result.weddingId, version: result.version, document: account },
      });
      return;
    }
    void sendAssets(result.weddingId);
  },

  chooseWedding: async (keep) => {
    const { cloudChoice: choice, raw } = get();
    if (!choice) throw new Error("There is no choice between weddings to make.");
    if (keep === "account") {
      // The copy first, and awaited: this device's wedding is stored before
      // anything replaces it.
      await useCopies.getState().keep(raw, "This device’s wedding, replaced by your account’s when you signed in.");
      set({ cloudChoice: null, weddingId: choice.weddingId });
      get().replaceDocument(choice.document, { fromCloud: true });
      // Undo reaches back into the other wedding otherwise.
      set({ past: [], future: [] });
      agreeOn(choice.document, choice.version);
    } else {
      const result = await pushDocument(choice.weddingId, raw, choice.version);
      if (!result.ok) {
        // The question stays open either way. Moved while it was open:
        // merging would mix two weddings a slice at a time, so it is asked
        // again about what the account holds now. Not sent: nothing changed.
        set(
          result.reason === "conflict"
            ? {
                cloudChoice: { weddingId: choice.weddingId, version: result.version, document: asRecord(result.document) },
                cloudError: null,
              }
            : { cloudError: "Your account could not be reached, so nothing has changed. Try again." },
        );
        return;
      }
      // After the push rather than before: the account's own history already
      // holds what it replaced, so this copy is the convenient one, not the
      // only one.
      await useCopies.getState().keep(choice.document, "Your account’s wedding, replaced by this device’s when you signed in.");
      set({ cloudChoice: null, weddingId: choice.weddingId });
      applyCloudResult(result, raw);
    }
    void sendAssets(choice.weddingId);
  },

  syncToCloud: async () => {
    const state = get();
    if (state.away) return;
    if (state.cloudUnstarted) return startAgain();
    // "conflict" refuses as firmly as "disabled" does. Both conflict paths
    // below call `replaceDocument`, which schedules a persist, whose timer
    // ends here 250ms later — pushing the merged document (still holding
    // *local's* value for every conflicted slice) at the version the server
    // just reported. The compare-and-set would succeed, the partner's edit
    // would be gone, and the conflict UI would clear itself having chosen
    // "keep mine" on the user's behalf. Nothing is pushed until the last
    // conflict is resolved; `resolveConflicts` then schedules its own push.
    // "choosing" refuses too: until the person picks, this device's document
    // is not the account's to overwrite. So does not knowing which wedding
    // this is — a start that never reached the account.
    const { weddingId } = state;
    if (
      weddingId === null ||
      state.cloudStatus === "disabled" ||
      state.cloudStatus === "conflict" ||
      state.cloudStatus === "choosing"
    ) {
      return;
    }
    if (pushing) {
      pushAsked = true;
      return;
    }
    pushing = true;
    clearTimeout(cloudRetryTimer);
    set({ cloudStatus: "syncing" });
    const pushed = state.raw;
    let result: PushResult;
    try {
      result = await pushDocument(weddingId, pushed, state.cloudVersion ?? 0);
    } finally {
      pushing = false;
    }
    const again = pushAsked;
    pushAsked = false;
    applyCloudResult(result, pushed);
    // `applyCloudResult` may already be pushing a merge, which carries these edits.
    if (again && !pushing && !sameParts(get().raw, pushed)) void get().syncToCloud();
    // A partner's save announced while this push was in flight was refused
    // by the pull; nothing else would ask for it until the next event.
    if (pullAfterPush) {
      pullAfterPush = false;
      void get().pullFromCloud();
    }
  },

  pullFromCloud: async () => {
    const before = get();
    if (before.away) return;
    if (before.cloudUnstarted) return startAgain();
    if (before.cloudStatus === "syncing") pullAfterPush = true;
    if (before.cloudStatus === "disabled" || before.cloudStatus === "syncing" || before.cloudStatus === "choosing") {
      return;
    }
    // A pull with nothing agreed yet is not a valid pull: with an empty
    // `cloudAgreed`, every slice classifies as changed-on-both-sides against
    // every other slice. `startCloudSync` leaves exactly that state
    // (`cloudVersion: null`) when its first fetch was unreachable, so the
    // next successful poll would otherwise turn a transient network failure
    // into a document-wide conflict. A full start sets a baseline, or leaves
    // a wedding this account is no longer on.
    if (before.weddingId === null) return;
    if (before.cloudVersion === null) return startAgain();

    const result = await fetchCloudDocument(before.weddingId, before.cloudVersion);
    if (!result.ok) {
      if (result.reason === "unreachable") {
        // A waiting choice or a waiting change stays waiting: "error" would let the next push through,
        // or stop the next look from sending.
        const waiting = get().cloudStatus;
        if (waiting !== "conflict" && waiting !== "queued") set({ cloudStatus: "error", cloudError: "The cloud could not be reached." });
      } else {
        // Refused: most likely this account was taken off the wedding while
        // the tab was open. Which wedding this device holds is a start's
        // decision, not a merge's.
        await get().startCloudSync();
      }
      return;
    }

    // Re-read after the awaits above. The snapshot taken before the fetch is
    // one network round trip old; merging against it would discard anything
    // the user typed while it was in flight and then push the discard.
    const state = get();
    if (state.cloudStatus === "disabled" || state.cloudStatus === "syncing") return;
    // Nothing has changed on the server since we last agreed - the common
    // case on every tick of the poll. No document means "unchanged since the
    // version we asked about", which is not the version we hold now if our own
    // push landed in between: merging that as an empty server document would
    // read every part as deleted there.
    if (result.document === undefined || result.version === state.cloudVersion) {
      // Reachable again, and a push that queued has not been retried: the
      // `online` event can fire before the network is really back. An error is
      // retried too: only a push that lands proves nothing is left unsent.
      if (state.cloudStatus === "queued" || state.cloudStatus === "error") void get().syncToCloud();
      return;
    }

    const serverRaw = (result.document ?? {}) as Record<string, unknown>;
    const merged = mergeCloudDocument(state.raw, serverRaw, state.cloudAgreed, dayOf);

    if (merged.conflicts.length > 0) {
      get().replaceDocument(merged.raw, { fromCloud: true });
      set({
        cloudStatus: "conflict",
        cloudConflicts: merged.conflicts,
        cloudVersion: result.version,
        cloudAgreed: merged.agreed,
      });
    } else if (merged.adopted) {
      get().replaceDocument(merged.raw, { fromCloud: true });
      set({ cloudVersion: result.version, cloudAgreed: merged.agreed });
      if (!sameParts(merged.raw, serverRaw)) void get().syncToCloud();
    } else {
      // The version moved but nothing here changed — usually our own write
      // coming back, or the other tab echoing it. Record the version and
      // stop: replacing the document would remount every tool for nothing,
      // and pushing it back is how two open tabs ping-pong forever.
      set({ cloudVersion: result.version, cloudAgreed: merged.agreed });
    }

    // Something moved elsewhere, so fonts and artwork may have too.
    const { weddingId } = get();
    if (weddingId) void sendAssets(weddingId);
  },

  resolveConflicts: (keys, choice) => {
    const state = get();
    const settled = state.cloudConflicts.filter((c) => keys.includes(c.key));
    if (settled.length === 0) return;
    const remaining = state.cloudConflicts.filter((c) => !keys.includes(c.key));
    let raw = state.raw;
    const take = (from: Record<string, unknown>) => {
      const next = settled.reduce((doc, { key, theirs }) => withPart(doc, key, theirs), from);
      // The published day follows the timeline and the event it is made from.
      return settled.some(({ slice }) => slice === "timeline" || slice === "event") ? { ...next, day: dayOf(next) } : next;
    };
    if (choice === "theirs") raw = take(raw);
    const parts = partsOf(raw);
    const cloudAgreed = { ...state.cloudAgreed };
    for (const { key } of settled) {
      // A part taken out on the side chosen is agreed as not there.
      if (parts.has(key)) cloudAgreed[key] = partFingerprint(parts.get(key));
      else delete cloudAgreed[key];
    }

    // A partner's value once chosen stands in history too, or undo takes it
    // back out; an older entry differs from both sides and would keep its own.
    const chosen = (entries: HistoryEntry[]) =>
      choice === "mine"
        ? entries
        : entries.map((entry) => ({ ...entry, raw: settleSeats(take(entry.raw)) }));
    if (remaining.length === 0) raw = settleSeats(raw);

    set({
      raw,
      doc: migrate(raw),
      past: chosen(state.past),
      future: chosen(state.future),
      cloudConflicts: remaining,
      cloudAgreed,
      // Still "conflict" while any remain, which keeps `syncToCloud` refusing
      // to push a half-resolved document. The last resolution flips it to
      // "idle", and the persist scheduled below then pushes normally.
      cloudStatus: remaining.length > 0 ? "conflict" : "idle",
    });
    persist(raw);
  },
}));

/**
 * History holds whole weddings, so what arrives from a partner is put into
 * every entry, or undo takes it back out of the account.
 *
 * shortcut: merged part by part, so undoing an edit to one guest also undoes a
 * partner's later edit to that same guest; merge field by field if that shows.
 */
function rebase(entries: HistoryEntry[], before: Record<string, unknown>, after: Record<string, unknown>): HistoryEntry[] {
  const base = fingerprintParts(before);
  return entries.map((entry) => ({ ...entry, raw: settleSeats(mergeCloudDocument(entry.raw, after, base, dayOf).raw) }));
}

/**
 * Add a document to the undo stack, folding it into the last entry when the two
 * are the same action moments apart.
 *
 * Coalescing looks at the entry already on the stack rather than the incoming
 * one, because the stack holds *previous* states: keeping the older of two
 * consecutive keystrokes is what makes one undo jump back to before the word.
 */
function pushHistory(
  past: HistoryEntry[],
  raw: Record<string, unknown>,
  label: string,
): HistoryEntry[] {
  const last = past[past.length - 1];
  if (last && last.label === label && Date.now() - last.at < COALESCE_MS) {
    return [...past.slice(0, -1), { ...last, at: Date.now() }];
  }
  const next = [...past, { raw, label, at: Date.now() }];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

/** Guests are a record keyed by id, so the badge is a key count. */
export const selectGuestCount = (s: KnotworkState): number => Object.keys(s.doc.guests).length;

/**
 * Write the document to IndexedDB now, then push it to the cloud shortly after.
 *
 * The local write is started synchronously, never from a timer. The tools
 * hand over their last edit from `beforeunload` and `pagehide`, and a timer
 * started there never fires: the page is gone first. A write deferred by even
 * 250ms lost every Seating edit made in the half-minute before a reload.
 * IndexedDB runs transactions in the order they were opened, so the last
 * write always lands last.
 */
function persist(raw: Record<string, unknown>, push = true, whole = false): void {
  const { away } = useKnotworkStore.getState();
  // Its copy here is being removed: an answer or a last edit arriving now must not put it back.
  if (typeof window === "undefined" || away === "leaving") return;
  const noted = (reason: unknown) => {
    // idb-keyval rejects with null when the browser aborts a write without saying why.
    const cause = reason ?? new Error("the browser stopped the save");
    reportError(cause, "saving on this device");
    // A save the user believes happened and did not is the worst outcome
    // here, so it goes on screen too.
    useKnotworkStore.setState({ saveError: `The wedding could not be saved: ${message(cause)}` });
  };
  if (away === "aside") {
    const { weddingId, cloudVersion, cloudAgreed } = useKnotworkStore.getState();
    if (weddingId === null) return;
    void putAside(raw, { weddingId, version: cloudVersion ?? 0, agreed: cloudAgreed }).then(() => {
      clearSpares(heldSpares());
      useKnotworkStore.setState({ savedAt: new Date().toISOString(), saveError: null });
      // After the page has caught up: the "leave site?" question of a failed save is still up until then.
      setTimeout(() => goOn(raw));
    }).catch(noted);
    return;
  }
  void saveMerged(whole, push && !whole).then((kept) => {
    // Another wedding was opened here meanwhile: this one is put aside instead.
    if (!kept) return heard(null);
    // Whether a failed save clears itself on the next edit is what a fix for it would rest on.
    if (useKnotworkStore.getState().saveError) reportProblem("saving on this device worked again");
    useKnotworkStore.setState({ savedAt: new Date().toISOString(), saveError: null });
    tabs?.postMessage(useKnotworkStore.getState().weddingId);
    // Only after the local write has landed. Local storage is the record
    // of what the user has if the cloud is unreachable, so it goes first.
    if (push) scheduleCloudPush();
  }).catch(noted);
}

/** The stored document as this tab last read or wrote it: what differs from it here was changed here. */
let onDevice: Record<string, unknown> = {};
/** The same, but only once a write is known to have landed: `onDevice` runs ahead of one the page may not live to finish. */
let landed: Record<string, unknown> = {};
/** What saves not yet heard of were sent with. */
let underWay: Array<Record<string, unknown>> = [];

/** Take what another tab stored into this one, keeping what was changed here since. */
function takeIn(stored: Record<string, unknown>): Record<string, unknown> {
  const { raw: mine } = useKnotworkStore.getState();
  // Nearly every save: nobody else wrote, so there is nothing to merge.
  if (same(stored, onDevice)) return mine;
  const { raw: merged, adopted } = mergeCloudDocument(mine, stored, fingerprintParts(onDevice), dayOf);
  // Nobody is asked about two tabs, so the seats are settled here even where both changed one table.
  const raw = { ...settleSeats(merged) };
  // The merge knows this version's sections. One a newer version added goes by who changed it, whole.
  let moved = adopted;
  for (const key of new Set([...Object.keys(mine), ...Object.keys(stored)])) {
    if (key === EXAMPLE_MARK || (SLICE_NAMES as readonly string[]).includes(key)) continue;
    const theirs = same(mine[key], onDevice[key]);
    if (theirs && !same(mine[key], stored[key])) moved = true;
    const from = theirs ? stored : mine;
    if (key in from) raw[key] = from[key];
    else delete raw[key];
  }
  if (!moved) return mine;
  // This tab's history predates the other's work, and undoing into it would take that back.
  useKnotworkStore.setState({ raw, doc: migrate(raw), past: [], future: [] });
  return raw;
}

/** Spares that cannot be read cost a last change, never the wedding. */
function sparesLeft(): Promise<Array<[string, Spare]>> {
  return readSpares().catch((cause: unknown) => {
    reportError(cause, "reading the last change kept here");
    return [];
  });
}

/** Those of the wedding opening here. */
async function sparesOf(left: Array<[string, Spare]>, weddingId: string | null, unaccounted: unknown): Promise<Array<[string, Spare]>> {
  const ours: Array<[string, Spare]> = [];
  // The latest first: where two changed one thing, the first put in stands.
  for (const [key, spare] of left.sort(([, a], [, b]) => b.at - a.at)) {
    // Its save did land, and what was changed since is not to be undone by it.
    if (await idbGet(landedKey(key))) clearSpares([key]);
    else if (spare.weddingId === weddingId) ours.push([key, spare]);
    // One put aside gets its change when it is opened again.
    else if (spare.weddingId !== null && (await isAside(spare.weddingId))) continue;
    // Another wedding was chosen before any account held this one, which is still the one stored here: the very one, or it is somebody else's.
    else if (unaccounted !== undefined && spare.link === null && [spare.base, ...spare.underWay].some((each) => same(unaccounted, each))) ours.push([key, spare]);
    else clearSpares([key]);
  }
  return ours;
}

/** The spares, and only then the marks that say they are not needed. */
function clearSpares(keys: readonly string[]): void {
  void dropSpares(keys)
    .then(() => idbDelMany(keys.map(landedKey)))
    .catch((cause: unknown) => reportError(cause, "clearing the spare of a change"));
}

/** Put in the changes that pages here were closed before they could store. */
function finish(spares: Array<[string, Spare]>, agreedAt: number): void {
  const stored = landed;
  let agreement: CloudLink | null = null;
  for (const [key, { document, base: before, underWay, link }] of spares) {
    try {
      const base = underWay.find((each) => same(stored, each)) ?? before;
      onDevice = base;
      // What is stored wins where both changed one thing: it may be the newer.
      takeIn(document);
      takeSpare(key);
      // Else what a partner had sent, which came with it, would look like a change made here. Only where nobody
      // stored since: over another tab's work it would let that replace the partner's without asking.
      if (link && link.version > (agreement?.version ?? agreedAt) && same(stored, base)) agreement = link;
    } catch (cause) {
      reportError(cause, "putting back the last change kept here");
    }
  }
  onDevice = stored;
  // The start decides how this device and the account meet, so nothing is sent before it has.
  persist(useKnotworkStore.getState().raw, false);
  // After the wedding, as ever: agreed to more than is stored would read as deleted here.
  if (agreement) void writeLink(agreement).catch((cause: unknown) => reportError(cause, "storing what the account last agreed"));
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Store the wedding with whatever other tabs stored since this one last looked,
 * read and written in one step, so no tab's edit is written over. `whole`
 * replaces what is stored instead. False when another wedding is open here
 * now, whose document is left alone.
 */
async function saveMerged(whole = false, changedHere = false): Promise<boolean> {
  let kept = true;
  let written: Record<string, unknown> | null = null;
  let last = onDevice;
  let settled = false;
  const { raw: sent, weddingId: under, readAs: read, cloudVersion, cloudAgreed } = useKnotworkStore.getState();
  // Only a spare: what matters is whether the save itself fails, which is said.
  // None for what came from the account, which has it, nor for a whole replacement, which is not a change to what is stored.
  const link = under !== null && cloudVersion !== null ? { weddingId: under, version: cloudVersion, agreed: cloudAgreed } : null;
  const spare = changedHere ? keepSpare({ document: sent, base: landed, underWay: [onDevice, ...underWay], weddingId: under ?? read, link, at: Date.now() }) : { covers: [...heldSpares()] };
  if ("kept" in spare) spare.kept.catch((cause: unknown) => reportError(cause, "keeping a spare of the last change"));
  underWay = [...underWay, sent];
  await saveSettled(STORAGE_KEY, sent, [LINK_KEY, OPEN_KEY], (stored, link, open) => {
    settled = true;
    const { raw: mine, weddingId, readAs, away } = useKnotworkStore.getState();
    const here = weddingId ?? readAs;
    const whose = (link as CloudLink | undefined)?.weddingId ?? open ?? here;
    const others = here !== null && whose !== here;
    // Put aside, or left, since this was asked for: what is stored is no longer this tab's to change.
    if (away || (others && open !== here)) {
      kept = false;
      return stored;
    }
    last = onDevice;
    // Another wedding's document is never mixed into this one.
    written = whole || others || stored === undefined ? mine : takeIn(asRecord(stored));
    onDevice = written;
    return written;
  }, () => (kept ? spare.covers.map(landedKey) : [])).catch((cause: unknown) => {
    if (written && onDevice === written) onDevice = last;
    throw cause;
  }).finally(() => (underWay = underWay.filter((each) => each !== sent)));
  // Written as the page was closing, which it then did not.
  if (!settled) onDevice = sent;
  landed = written ?? (settled ? landed : sent);
  // One not stored here is still to be put aside, unless the wedding was left.
  if (kept || useKnotworkStore.getState().away === "leaving") clearSpares(spare.covers);
  return kept;
}

/**
 * Every tab holds its own copy of the wedding, and the stored document is where
 * they meet. A write tells the other tabs, and each takes it in.
 *
 * Unless the two hold different weddings: the device keeps one, the last opened.
 * A tab on that one writes it back; a tab on another puts its own aside and goes to it.
 */
const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(STORAGE_KEY);
tabs?.addEventListener("message", (event: MessageEvent<string | null>) => void heard(event.data));

async function heard(said: string | null): Promise<void> {
  const before = onDevice;
  // The document first: if it is already another wedding's, the two read after it say so.
  const [stored, link, open] = await Promise.all([idbGet(STORAGE_KEY), readLink(), readOpenChoice()]);
  const { status, raw: mine, weddingId, readAs, cloudVersion, cloudAgreed, away } = useKnotworkStore.getState();
  if (status !== "ready" || away) return;
  const here = weddingId ?? readAs;
  const held = link?.weddingId ?? open;
  if (here && [said, held].some((theirs) => theirs && theirs !== here)) {
    // Told of an edit here only once the other wedding was open: that edit is in the copy put aside, not in this tab.
    if (here !== open) return handOver(open ?? held ?? said!, said === here);
    persist(mine, false, true);
    if (weddingId && cloudVersion !== null) void writeLink({ weddingId, version: cloudVersion, agreed: cloudAgreed });
    return;
  }
  if (stored === undefined) return;
  // This tab saved or read since: what was read above may be older than that, and would look like a deletion.
  if (onDevice !== before) return heard(said);
  takeIn(asRecord(stored));
  landed = onDevice = asRecord(stored);
}

/** Where a page that put its wedding aside is headed. */
let goingTo: string | null = null;

/**
 * Another wedding is open on this device now: this one's work is kept under its
 * own name, and only then does the page go to that one. A write that fails
 * leaves it here saying so, and the next edit tries again.
 */
function handOver(open: string, behind = false): void {
  goingTo = open;
  useKnotworkStore.setState({ away: "aside" });
  const { weddingId, raw } = useKnotworkStore.getState();
  // Still starting: it holds only what it read, which was put aside when the other was opened.
  if (behind || weddingId === null) goOn(raw);
  else persist(raw);
}

function goOn(kept: Record<string, unknown>): void {
  // Something typed while that was being written has a write of its own, which goes on instead.
  if (goingTo === null || kept !== useKnotworkStore.getState().raw) return;
  window.location.assign(`/open/${goingTo}?next=${encodeURIComponent(window.location.pathname)}`);
  goingTo = null;
}

/** One retried start at a time: every edit and look asks while one is out. */
let starting: Promise<void> | null = null;
function startAgain(): Promise<void> {
  starting ??= useKnotworkStore.getState().startCloudSync().finally(() => (starting = null));
  return starting;
}

let cloudPushTimer: ReturnType<typeof setTimeout> | undefined;
let cloudRetryTimer: ReturnType<typeof setTimeout> | undefined;
let assetRetryTimer: ReturnType<typeof setTimeout> | undefined;
/** A pull was refused because a push was in flight; asked again once it answers. */
let pullAfterPush = false;
/**
 * One push at a time. A second sent before the first is answered carries the old
 * version, is refused against this tab's own work, and that refusal can arrive
 * after a later save and undo it.
 */
let pushing = false;
let pushAsked = false;

function scheduleCloudPush(): void {
  clearTimeout(cloudPushTimer);
  cloudPushTimer = setTimeout(() => void useKnotworkStore.getState().syncToCloud(), CLOUD_PUSH_DELAY_MS);
}

/** Fonts and artwork, to and from the account. One the account refuses is said, and sent again. */
async function sendAssets(weddingId: string, left = ASSET_RETRIES): Promise<void> {
  clearTimeout(assetRetryTimer);
  const { unsent } = await syncAssets(weddingId);
  // Not being able to look says nothing either way, so what was last said stands.
  if (unsent !== null) useKnotworkStore.setState({ assetsUnsent: unsent > 0 });
  clearTimeout(assetRetryTimer);
  if (unsent !== 0 && left > 0) assetRetryTimer = setTimeout(() => void sendAssets(weddingId, left - 1), CLOUD_RETRY_MS);
}

function retryCloudPush(): void {
  clearTimeout(cloudRetryTimer);
  cloudRetryTimer = setTimeout(() => void useKnotworkStore.getState().syncToCloud(), CLOUD_RETRY_MS);
}

/**
 * Which of the account's weddings this device holds, while the account is
 * still on it: the one last opened here; else the one it last synced with;
 * else the couple's own; else the only one. A planner with several clients
 * and none opened here chooses.
 */
export function weddingToOpen(
  weddings: ReadonlyArray<Pick<WeddingListing, "weddingId" | "role">>,
  chosen: string | null,
  link: CloudLink | null,
): string | null {
  const on = (weddingId: string | undefined) => weddings.some((w) => w.weddingId === weddingId);
  if (chosen && on(chosen)) return chosen;
  if (link && on(link.weddingId)) return link.weddingId;
  const own = weddings.find((w) => w.role === "partner");
  if (own) return own.weddingId;
  return weddings.length === 1 ? weddings[0]!.weddingId : null;
}

/** Whether two documents hold the same parts: what a merge has to send is what differs from the account's. */
function sameParts(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const x = fingerprintParts(a);
  const y = fingerprintParts(b);
  return Object.keys(x).length === Object.keys(y).length && Object.entries(x).every(([key, fp]) => y[key] === fp);
}

/** Record that this device and the account hold the same document. */
function agreeOn(raw: Record<string, unknown>, version: number): void {
  useKnotworkStore.setState({
    cloudStatus: "idle",
    cloudVersion: version,
    cloudAgreed: fingerprintParts(raw),
    cloudConflicts: [],
    cloudError: null,
  });
}

// Whatever changes the agreement is stored with it — see `CloudLink`. One
// subscription rather than a write beside every `setState` that touches these,
// so no path can move the baseline without storing it.
useKnotworkStore.subscribe((state, prev) => {
  if (typeof window === "undefined") return;
  if (state.away || state.weddingId === null || state.cloudVersion === null) return;
  if (
    state.weddingId === prev.weddingId &&
    state.cloudVersion === prev.cloudVersion &&
    state.cloudAgreed === prev.cloudAgreed
  ) {
    return;
  }
  void writeLink({ weddingId: state.weddingId, version: state.cloudVersion, agreed: state.cloudAgreed });
});

// Leaving was refused, so what `persist` held back is kept after all.
useKnotworkStore.subscribe((state, prev) => {
  if (prev.away !== "leaving" || state.away) return;
  // Another tab may have opened a different wedding meanwhile.
  void readOpenChoice().then((open) => {
    const { away, weddingId, raw } = useKnotworkStore.getState();
    if (away) return;
    if (open && open !== weddingId) handOver(open);
    else persist(raw, false);
  });
});

// Nothing reaches the account while either waits for an answer, so a wedding left there is one not being saved.
useKnotworkStore.subscribe((state, prev) => {
  if (state.cloudStatus === prev.cloudStatus) return;
  if (state.cloudStatus === "conflict" || state.cloudStatus === "choosing") reportProblem(`account sync waits for a choice: ${state.cloudStatus}`);
});

/**
 * Fold a write's answer back into the store.
 *
 * Shared by every path that pushes, and deliberately not a store action: it is
 * called from `persist`'s timer as well as from the actions, and
 * reaching for `setState` directly is what the persist path already does.
 *
 * A conflict is merged per slice, never overwritten wholesale. Slices that
 * changed on both sides are parked in `cloudConflicts` for the user to choose
 * between; every other slice's server value is adopted immediately.
 *
 * `pushed` is the document the caller actually sent. Agreement is recorded
 * against *that*, not against whatever `raw` happens to be when the response
 * lands: a keystroke during the round trip would otherwise be recorded as
 * agreed with a server that never received it, and the next merge would treat
 * that slice as unchanged here and quietly take the partner's value over it.
 */
function applyCloudResult(result: PushResult, pushed?: Record<string, unknown>): void {
  if (result.ok) {
    useKnotworkStore.setState({
      cloudStatus: "idle",
      cloudVersion: result.version,
      cloudConflicts: [],
      cloudAgreed: fingerprintParts(pushed ?? useKnotworkStore.getState().raw),
      cloudError: null,
    });
    // No asset sync here. This runs after every debounced edit burst, and
    // fonts and artwork only change on upload — listing the bucket and
    // reading every blob out of IndexedDB on each keystroke burst buys
    // nothing. `startCloudSync` and `pullFromCloud` cover the two cases where
    // something might actually have changed elsewhere.
    return;
  }
  if (result.reason === "conflict") {
    const state = useKnotworkStore.getState();
    const merged = mergeCloudDocument(state.raw, result.document as Record<string, unknown>, state.cloudAgreed, dayOf);
    state.replaceDocument(merged.raw, { fromCloud: true });

    if (merged.conflicts.length > 0) {
      useKnotworkStore.setState({
        cloudStatus: "conflict",
        cloudConflicts: merged.conflicts,
        cloudVersion: result.version,
        cloudAgreed: merged.agreed,
      });
    } else {
      // Every differing slice resolved cleanly - finalize by pushing the
      // merged document at the version the server just reported.
      useKnotworkStore.setState({ cloudStatus: "idle", cloudVersion: result.version, cloudAgreed: merged.agreed });
      if (!sameParts(merged.raw, result.document as Record<string, unknown>)) void useKnotworkStore.getState().syncToCloud();
    }
    return;
  }
  if (result.reason === "queued") {
    useKnotworkStore.setState({ cloudStatus: "queued" });
    retryCloudPush();
    return;
  }
  if (result.reason === "invalid") {
    // The codes only: the errors themselves name guests and tables.
    reportProblem(`account refused a save: ${result.codes.join(", ")}`);
    useKnotworkStore.setState({
      cloudStatus: "error",
      cloudError: `This wedding could not be saved to the cloud: ${result.errors.join("; ")}`,
    });
    return;
  }
  reportProblem(`account could not save: ${result.status}`);
  useKnotworkStore.setState({ cloudStatus: "error", cloudError: unavailableMessage(result.status) });
  if (isPassing(result.status)) retryCloudPush();
}

/** What a refused push says: signed out and throttled are not the same as the cloud being down. */
function unavailableMessage(status: number): string {
  if (status === 401) return "You are signed out, so the cloud did not save this.";
  if (status === 429) return "Saving too often for the cloud. It is sent again in a minute.";
  return "The cloud could not save this wedding.";
}

/**
 * Resolves once the wedding as it now stands is in this device's storage, and
 * rejects if it cannot be. For a caller about to tell the server something
 * that is only true once the edit is kept.
 */
export async function confirmSaved(): Promise<void> {
  if (typeof window === "undefined") return;
  if (!(await saveMerged())) throw new Error("Another wedding is open on this device.");
}

/**
 * For tests: settle the local write and cancel the pending cloud push, so a
 * push scheduled in one test cannot fire against the next test's mocks.
 */
export async function flushPersist(): Promise<void> {
  clearTimeout(cloudPushTimer);
  clearTimeout(cloudRetryTimer);
  clearTimeout(assetRetryTimer);
  if (typeof window === "undefined") return;
  await saveMerged();
  useKnotworkStore.setState({ savedAt: new Date().toISOString() });
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
