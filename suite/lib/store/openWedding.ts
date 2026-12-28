import { del as idbDel, get as idbGet, set as idbSet, setMany as idbSetMany, update as idbUpdate } from "idb-keyval";
import { hasContent, summarise } from "@/lib/model/content";
import { forgetLink, LINK_KEY, readLink, type CloudLink } from "@/lib/documents/cloudSync";
import { migrateLegacyKeys } from "./migrateKeys";
import { forgetSpares } from "./spare";
import { STORAGE_KEY } from "./useKnotworkStore";

/** The wedding this device was last asked to open — read by the next start. */
export const OPEN_KEY = "knotwork.cloud.open";
const stashKey = (weddingId: string) => `knotwork.wedding.${weddingId}`;

interface Stash {
  document: unknown;
  link: CloudLink;
}

/** One tab at a time: opening and leaving each read, then write what they read about. */
function alone<T>(work: () => Promise<T>): Promise<T> {
  // Tests run without locks; every browser the app supports has them.
  return typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request(STORAGE_KEY, work) : work();
}

/** Whether this device put a copy of that wedding aside, which may hold edits the account never got. */
export async function isAside(weddingId: string): Promise<boolean> {
  return (await idbGet(stashKey(weddingId))) !== undefined;
}

/**
 * What a tab still on that wedding holds, once another is open on this device:
 * newer than the copy the swap put aside. With no copy there, the wedding was
 * left meanwhile, and is not put back. One write, begun at once: this may be
 * the last edit of a page that is closing, which cannot wait its turn.
 */
export async function putAside(document: unknown, link: CloudLink): Promise<void> {
  const left = new Error("left meanwhile");
  try {
    await idbUpdate<Stash>(stashKey(link.weddingId), (aside) => {
      // Refusing here writes nothing, where returning nothing would leave an empty copy behind.
      if (!aside) throw left;
      return { document, link };
    });
  } catch (cause) {
    if (cause !== left) throw cause;
  }
}

export async function readOpenChoice(): Promise<string | null> {
  return ((await idbGet(OPEN_KEY)) as string | undefined) ?? null;
}

/**
 * Open one of the account's weddings on this device: a swap, never a merge.
 *
 * Storage only — run where neither the store nor a tool is loaded (`/open`),
 * so no late write from the page being left can land on the wedding being
 * opened. The one open now is put aside under its own id with its link, and
 * comes back exactly as it was when it is opened again.
 *
 * A wedding on this device that no account holds is not put aside: it stays
 * where it is, and the start asks how it and the opened one meet — the same
 * question as any first sign-in, since both may have work in them.
 */
export function openWedding(weddingId: string): Promise<void> {
  return alone(() => open(weddingId));
}

async function open(weddingId: string): Promise<void> {
  // `/open` runs before the store has started, so before the store's own
  // migration: without this, a device still holding the old keys reads no
  // link, skips the swap, and the next start brings the wedding being left
  // back as the one just opened.
  await migrateLegacyKeys();
  const link = await readLink();
  if (link && link.weddingId !== weddingId) {
    const current: unknown = await idbGet(STORAGE_KEY);
    if (current !== undefined) await idbSet(stashKey(link.weddingId), { document: current, link } satisfies Stash);
    await swapTo(weddingId, (await idbGet(stashKey(weddingId))) as Stash | undefined);
  } else if (!link && (await isAside(weddingId)) && !hasContent(summarise((await idbGet(STORAGE_KEY)) ?? {}))) {
    // Nothing is open here, as after another account signed in: the copy put aside comes back.
    await swapTo(weddingId, (await idbGet(stashKey(weddingId))) as Stash);
  } else {
    await idbSet(OPEN_KEY, weddingId);
  }
}

/** In one write, so a tab that reads midway never finds one wedding's document under another's name. */
async function swapTo(weddingId: string, stash: Stash | undefined): Promise<void> {
  await idbSetMany([
    [STORAGE_KEY, stash?.document],
    [LINK_KEY, stash?.link],
    [OPEN_KEY, weddingId],
  ]);
  await idbDel(stashKey(weddingId));
  // A tab still on the one put aside must not go on writing it where this one now is.
  if (typeof BroadcastChannel === "undefined") return;
  const tabs = new BroadcastChannel(STORAGE_KEY);
  tabs.postMessage(weddingId);
  tabs.close();
}

/**
 * After leaving a wedding: its copy goes from this device too. Leaving is
 * choosing not to have it; a planner in particular should not keep a client's
 * plans after walking away from them.
 */
export function closeWedding(weddingId: string): Promise<void> {
  return alone(async () => {
    await idbDel(stashKey(weddingId));
    // Another tab may have opened a different one, which is not this one's to remove.
    const now = (await readLink())?.weddingId ?? (await readOpenChoice());
    if (!now || now === weddingId) {
      await idbDel(STORAGE_KEY);
      await forgetLink();
      await idbDel(OPEN_KEY);
      await forgetSpares(null);
    }
    await forgetSpares(weddingId);
  });
}

/** A client wedding left from the list: if it was put aside on this device, that copy goes too. */
export function forgetAside(weddingId: string): Promise<void> {
  return alone(async () => {
    await idbDel(stashKey(weddingId));
    await forgetSpares(weddingId);
  });
}
