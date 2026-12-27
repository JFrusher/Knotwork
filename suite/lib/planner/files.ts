import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { newId } from "@/lib/model/ids";

/** Seen only by the planner: `{owner}/{record id}/{name}`, the record a client or a supplier. */
export const PLANNER_BUCKET = "planner-files";
/** Seen by everyone on the wedding: `{wedding id}/{name}`. */
export const WEDDING_BUCKET = "wedding-files";
type Bucket = typeof PLANNER_BUCKET | typeof WEDDING_BUCKET;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Storage keys take only some characters: accents come off their letters, and the rest become `_`. */
export const safeFileName = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\w .()&'-]/g, "_").slice(-120).replace(/^\./, "_");

const account = z.string().min(1);
export const fileQuery = z.object({ folder: z.uuid(), account });
const name = z.string().min(1).max(120).refine((n) => n === safeFileName(n));
export const fileBody = fileQuery.extend({ name });
export const sharedQuery = z.object({ wedding: z.uuid(), account });

/**
 * A supplier's quote among the wedding's files: `quote={team id}={unique id}={file name}`.
 * The unique id lets a second `image.jpg` be kept. No upload of another kind can hold a `=`.
 */
const QUOTE_FILE = /^quote=([\w-]+)=[\w-]+=(.+)$/;
export function quoteFileName(teamId: string, fileName: string): string {
  const prefix = `quote=${teamId}=${newId("f")}=`;
  // Made safe before it is cut as well as after: making safe can lengthen a name.
  return prefix + safeFileName(safeFileName(fileName).slice(prefix.length - 120));
}
export function readQuoteFileName(stored: string): { teamId: string; name: string } | null {
  const [, teamId, rest] = QUOTE_FILE.exec(stored) ?? [];
  return teamId && rest ? { teamId, name: rest } : null;
}

const sharedName = z.string().min(1).max(120).refine((n) => {
  const own = readQuoteFileName(n)?.name ?? n;
  return own === safeFileName(own);
});
export const sharedBody = sharedQuery.extend({ name: sharedName });

export interface ClientFile {
  name: string;
  size: number;
  /** A download link that lasts an hour. */
  url: string;
}

export async function listFiles(client: SupabaseClient, from: Bucket, folder: string): Promise<ClientFile[]> {
  const bucket = client.storage.from(from);
  const { data, error } = await bucket.list(folder, { limit: 1000 });
  if (error) throw new Error(error.message);
  if (data.length === 0) return [];
  const signed = await bucket.createSignedUrls(data.map((f) => `${folder}/${f.name}`), 3600, { download: true });
  if (signed.error) throw new Error(signed.error.message);
  return data.map((file, i) => {
    const url = signed.data[i]?.signedUrl;
    if (!url) throw new Error("A file has no download link.");
    return { name: file.name, size: Number(file.metadata?.["size"] ?? 0), url };
  });
}

/** Where the browser puts one file's bytes, or why it may not. */
export async function signUpload(client: SupabaseClient, into: Bucket, path: string): Promise<{ uploadUrl: string } | { refused: string }> {
  const { data, error } = await client.storage.from(into).createSignedUploadUrl(path);
  if (!error) return { uploadUrl: data.signedUrl };
  if (/already exists/i.test(error.message)) return { refused: "A file with that name is already here." };
  if (/row-level security/i.test(error.message)) return { refused: "There is room for 100 files, suppliers' files on the Money page included. Delete one to add another, or reload if this wedding or record has gone." };
  throw new Error(error.message);
}

/** Moves one of the planner's files to where the couple see it. Copied first, so a failure loses nothing. */
export async function shareFile(client: SupabaseClient, from: string, to: string): Promise<{ refused: string } | null> {
  const { error } = await client.storage.from(PLANNER_BUCKET).copy(from, to, { destinationBucket: WEDDING_BUCKET });
  if (error && /already exists/i.test(error.message)) return { refused: "A shared file already has that name." };
  if (error && /row-level security/i.test(error.message)) return { refused: "That could not be shared. There is room for 100 shared files." };
  if (error) throw new Error(error.message);
  const removed = await client.storage.from(PLANNER_BUCKET).remove([from]);
  if (removed.error) return { refused: "It is shared now, but your own copy could not be deleted. Delete it here." };
  return null;
}

export async function removeFiles(client: SupabaseClient, from: Bucket, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await client.storage.from(from).remove(paths);
  if (error) throw new Error(error.message);
}

/** Every file under one client, or under every client of an account. Storage has no cascade. */
export async function removeClientFiles(client: SupabaseClient, owner: string, clientId: string): Promise<void> {
  const folder = `${owner}/${clientId}`;
  // A page at a time: each pass removes what it listed, so the next lists the rest.
  for (;;) {
    const { data, error } = await client.storage.from(PLANNER_BUCKET).list(folder, { limit: 1000 });
    if (error) throw new Error(error.message);
    if (data.length === 0) return;
    await removeFiles(client, PLANNER_BUCKET, data.map((file) => `${folder}/${file.name}`));
  }
}

export async function removeAllFiles(client: SupabaseClient, owner: string): Promise<void> {
  const { data, error } = await client.storage.from(PLANNER_BUCKET).list(owner, { limit: 1000 });
  if (error) throw new Error(error.message);
  // Listed one level down, a client's folder shows as a name with no file of its own.
  for (const folder of data) await removeClientFiles(client, owner, folder.name);
}
