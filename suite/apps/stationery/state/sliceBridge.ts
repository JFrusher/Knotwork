import type { Knotwork } from "@jfrusher/knotwork";
import { useKnotworkStore, type WriteOptions } from "@/lib/store/useKnotworkStore";
import { keepThroughHistory } from "@/lib/store/unhistoried";
import { guestName, readGuests } from "@/lib/model/slices";
import type { GuestRow } from "../core/data/rows";
import { designFor, initialSuite, pieceOf, withDesign, type Design, type Suite } from "./design";
import { cardStyle, inStyle } from "./ourStyle";
import { load, VERSION, type GuestIdFor } from "./persist";

/**
 * Where Place cards' designs live: the `stationery` slice of the shared
 * wedding, so they travel with the backup, the sync and everything else.
 *
 * Stationery keeps no copy of them. Its store shows one piece of this slice, and
 * every design edit is written here first, on the wedding's one history.
 */

/** The wedding as the shared store holds it: stored and parsed. */
type Wedding = { raw: Record<string, unknown>; doc: Knotwork };

/** The suite the wedding holds — the starting one when it has none — and why, when some or all of it could not be read. */
export function readSuite({ raw, doc }: Wedding): { suite: Suite; problem: string | null } {
  const result = load(raw["stationery"], byName(doc));
  if (result.status === "ok") {
    const { version: _version, savedAt: _savedAt, ...suite } = result.data;
    return { suite, problem: result.problem };
  }
  return { suite: initialSuite(), problem: result.status === "discarded" ? `${result.reason} Starting fresh.` : null };
}

export function writeSuite(suite: Suite, options: WriteOptions): void {
  useKnotworkStore
    .getState()
    .setSlice("stationery", { version: VERSION, savedAt: new Date().toISOString(), ...suite }, options);
}

/** `pieceId` when the suite still has it, otherwise its first piece. */
function resolvePieceId(suite: Suite, pieceId: string | null): string {
  return suite.pieces.some((p) => p.id === pieceId) ? pieceId! : suite.pieces[0]!.id;
}

/** One piece as it is drawn, in the couple's style if it is set to that. */
export const designIn = (wedding: Wedding, suite: Suite, pieceId: string): Design =>
  designFor(suite, inStyle(pieceOf(suite, pieceId), cardStyle(wedding.doc)));

/** One piece of the wedding's stationery as the editor sees it. */
export function readDesign(
  wedding: Wedding,
  pieceId: string | null,
): { design: Design; pieceId: string; suite: Suite; problem: string | null } {
  const { suite, problem } = readSuite(wedding);
  const resolved = resolvePieceId(suite, pieceId);
  return { design: designIn(wedding, suite, resolved), pieceId: resolved, suite, problem };
}

/** Writes the editor's view of one piece back into the wedding. */
export function writeDesign(design: Design, pieceId: string, options: WriteOptions): void {
  const { suite } = readSuite(useKnotworkStore.getState());
  writeSuite(withDesign(suite, pieceId, design), options);
}

/**
 * Writes a change made to one piece as it is `shown`. A piece in Our style is
 * written as it is drawn only when its look is what changed: printing it, or
 * folding a pane away, leaves it as it was.
 */
export function writeChange(shown: Design, change: Partial<Design>, pieceId: string, options: WriteOptions): void {
  const { suite } = readSuite(useKnotworkStore.getState());
  const look = (["card", "sheet", "template", "designId", "currentLook"] as const).some((key) => key in change);
  const from = look ? shown : designFor(suite, pieceOf(suite, pieceId));
  writeSuite(withDesign(suite, pieceId, { ...from, ...change }), options);
}

/**
 * The guest an old save's row printed, by name — the only thing a stored row
 * and a guest have in common. A name two guests share matches neither. Built
 * on first use: only a save from before version 3 asks.
 */
function byName(doc: Knotwork): GuestIdFor {
  let index: Map<string, string | null> | null = null;
  const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
  return (row: GuestRow) => {
    if (!index) {
      index = new Map();
      for (const guest of Object.values(readGuests(doc))) {
        const name = key(guestName(guest));
        index.set(name, index.has(name) ? null : guest.id);
      }
    }
    const name = row["Name"] || [row["First Name"], row["Last Name"]].filter(Boolean).join(" ");
    return index.get(key(name ?? "")) ?? null;
  };
}

/**
 * What each piece was last printed as is a fact about paper, not an edit:
 * undo and redo keep it as it is now, piece by piece.
 */
keepThroughHistory((now, restored) => {
  const printedNow = new Map<unknown, unknown>(
    pieceList(now["stationery"]).map((p) => [p["id"], p["printed"]]),
  );
  const target = restored["stationery"];
  const pieces = pieceList(target);
  if (pieces.length === 0) return restored;
  return {
    ...restored,
    stationery: {
      ...(target as Record<string, unknown>),
      pieces: pieces.map((p) => (printedNow.has(p["id"]) ? { ...p, printed: printedNow.get(p["id"]) } : p)),
    },
  };
});

/** The pieces of a stored stationery slice, or none for any other shape. */
function pieceList(slice: unknown): Array<Record<string, unknown>> {
  const pieces = typeof slice === "object" && slice !== null ? (slice as Record<string, unknown>)["pieces"] : null;
  return Array.isArray(pieces) ? (pieces as Array<Record<string, unknown>>) : [];
}
