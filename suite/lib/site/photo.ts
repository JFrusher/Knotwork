import { get, keys, set } from "idb-keyval";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { contentKey } from "@/apps/timeline/state/blobStore";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { readPhoto } from "./site";

/**
 * The website's cover photo. The wedding holds its id, a hash of its bytes;
 * the bytes are in this browser's IndexedDB under that id, and on an account
 * with the wedding's other uploads (`portableAssets.ts`, which the four
 * functions at the foot are for).
 */
const KIND = "site.photo";

/** Wide enough for a laptop, small enough for a phone on a train. */
const MAX_EDGE = 1600;
/** Sealed and in base64 this stays under the 700,000 characters the server takes. */
const MAX_BYTES = 500_000;

/**
 * A chosen picture as the site keeps it: smaller, a JPEG, and drawn afresh,
 * so where and when it was taken do not go with it. Returns its id.
 */
export async function keepPhoto(file: Blob): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture could not be opened. Try a JPEG or a PNG.");
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const draw = canvas.getContext("2d")!;
  // A clear background would come out black.
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of [0.82, 0.65, 0.45]) {
    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (!jpeg) break;
    if (jpeg.size > MAX_BYTES) continue;
    const bytes = await jpeg.arrayBuffer();
    const id = await contentKey(KIND, bytes);
    await set(id, new Uint8Array(bytes));
    return id;
  }
  throw new Error("That picture could not be made small enough. Try another.");
}

/** The photo's bytes, or null when this device does not have them yet. */
export const photoBytes = async (id: string): Promise<Uint8Array<ArrayBuffer> | null> => (await get<Uint8Array<ArrayBuffer>>(id)) ?? null;

export const owns = (id: string): boolean => id.startsWith(`${KIND}-`);

export async function collectAssets(): Promise<Array<{ id: string; bytes: Uint8Array }>> {
  const id = readPhoto(useKnotworkStore.getState().doc.site);
  const bytes = id ? await photoBytes(id) : null;
  return id && bytes ? [{ id, bytes }] : [];
}

/** Every one here, not only the one in use, so a photo since replaced is not fetched again and again. */
export const heldAssetIds = async (): Promise<string[]> => (await keys()).map(String).filter(owns);

export async function acceptAsset(id: string, bytes: Uint8Array): Promise<void> {
  if (owns(id)) await set(id, bytes);
}
