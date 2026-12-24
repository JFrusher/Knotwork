import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const PLANNER_BUCKET = "planner-files";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Storage keys take only some characters: accents come off their letters, and the rest become `_`. */
export const safeFileName = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\w .()&'-]/g, "_").replace(/^\./, "_").slice(-120);

const account = z.string().min(1);
export const fileQuery = z.object({ client: z.uuid(), account });
export const fileBody = fileQuery.extend({ name: z.string().min(1).max(120).refine((n) => n === safeFileName(n)) });

export interface ClientFile {
  name: string;
  size: number;
  /** A download link that lasts an hour. */
  url: string;
}

export async function listFiles(client: SupabaseClient, owner: string, clientId: string): Promise<ClientFile[]> {
  const bucket = client.storage.from(PLANNER_BUCKET);
  const folder = `${owner}/${clientId}`;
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
export async function signUpload(client: SupabaseClient, path: string): Promise<{ uploadUrl: string } | { refused: string }> {
  const { data, error } = await client.storage.from(PLANNER_BUCKET).createSignedUploadUrl(path);
  if (!error) return { uploadUrl: data.signedUrl };
  if (/already exists/i.test(error.message)) return { refused: "A file with that name is already here." };
  if (/row-level security/i.test(error.message)) return { refused: "You can keep 100 files. Delete one to add another, or reload if this record has gone." };
  throw new Error(error.message);
}

export async function removeFiles(client: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await client.storage.from(PLANNER_BUCKET).remove(paths);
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
    await removeFiles(client, data.map((file) => `${folder}/${file.name}`));
  }
}

export async function removeAllFiles(client: SupabaseClient, owner: string): Promise<void> {
  const { data, error } = await client.storage.from(PLANNER_BUCKET).list(owner, { limit: 1000 });
  if (error) throw new Error(error.message);
  // Listed one level down, a client's folder shows as a name with no file of its own.
  for (const folder of data) await removeClientFiles(client, owner, folder.name);
}
