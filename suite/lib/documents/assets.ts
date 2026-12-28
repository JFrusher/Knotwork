import { acceptAsset, collectAssets, heldAssetIds } from "@/lib/documents/portableAssets";
import { browserClient } from "@/lib/accounts/browserClient";

/**
 * Fonts and artwork, over Supabase Storage. Uses the tools' own asset
 * registry (`portableAssets.ts`): the wedding-assets bucket only wants opaque
 * bytes under stable ids.
 */

interface AssetSyncResult {
  uploaded: number;
  downloaded: number;
  /** Held here and refused by the account this time; null when the account could not be looked at. */
  unsent: number | null;
}

const BUCKET = "wedding-assets";

/** One file onto the account now, and an error if it did not get there: `syncAssets` leaves a failed one for next time. */
export async function uploadAsset(weddingId: string, id: string, bytes: Uint8Array): Promise<void> {
  const { error } = await browserClient()!.storage.from(BUCKET).upload(`${weddingId}/${id}`, bytes, { upsert: true });
  if (error) throw new Error("That picture could not be saved to your account. Check your connection and try again.", { cause: error });
}

/** Sends what is waiting, then says whether the account has every font and picture this device holds. */
export async function allAssetsSent(weddingId: string | null): Promise<boolean> {
  const held = await heldAssetIds();
  if (held.length === 0) return true;
  const client = browserClient();
  if (!client || weddingId === null) return false;
  await syncAssets(weddingId);
  const { data, error } = await client.storage.from(BUCKET).list(weddingId);
  if (error) return false;
  const onServer = new Set(data.map((entry) => entry.name));
  return held.every((id) => onServer.has(id));
}

export async function syncAssets(weddingId: string): Promise<AssetSyncResult> {
  const client = browserClient();
  if (!client) return { uploaded: 0, downloaded: 0, unsent: 0 };
  const bucket = client.storage.from(BUCKET);

  // A failed list is not "the bucket is empty". Treating it as empty
  // re-uploads every font this device holds and downloads nothing, on every
  // sync, with nobody any the wiser — so a failure here stops the whole
  // exchange instead.
  //
  // ponytail: `list` pages at 100 objects and this reads only the first page.
  // Beyond 100 assets for one wedding the rest are invisible: pass
  // `{ limit, offset }` in a loop if a wedding ever gets that many.
  const { data: listed, error: listError } = await bucket.list(weddingId);
  if (listError) return { uploaded: 0, downloaded: 0, unsent: null };
  const onServer = new Set((listed ?? []).map((entry) => entry.name));

  let uploaded = 0;
  let unsent = 0;
  for (const asset of await collectAssets()) {
    if (onServer.has(asset.id)) continue;
    const { error } = await bucket.upload(`${weddingId}/${asset.id}`, asset.bytes, { upsert: true });
    if (error) unsent += 1;
    else {
      onServer.add(asset.id);
      uploaded += 1;
    }
  }

  const held = new Set(await heldAssetIds());
  let downloaded = 0;
  for (const id of onServer) {
    if (held.has(id)) continue;
    const { data, error } = await bucket.download(`${weddingId}/${id}`);
    if (error || !data) continue;
    await acceptAsset(id, new Uint8Array(await data.arrayBuffer()));
    downloaded += 1;
  }

  return { uploaded, downloaded, unsent };
}
