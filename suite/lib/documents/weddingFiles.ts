import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Remove every file a wedding uploaded: fonts, artwork and shared files, all `{wedding_id}/…`.
 *
 * Deleting the wedding's row does not do this: Postgres cascades never reach
 * Storage, so the files outlive the wedding unless they are removed here. Needs
 * a client that may delete them (the service role).
 */
export async function removeWeddingFiles(admin: SupabaseClient, weddingId: string): Promise<void> {
  for (const name of ["wedding-assets", "wedding-files"]) {
    const bucket = admin.storage.from(name);
    // A page at a time: each pass removes what it listed, so the next lists the rest.
    for (;;) {
      const { data, error } = await bucket.list(weddingId, { limit: 1000 });
      if (error) throw new Error(error.message);
      if (data.length === 0) break;
      const { error: removeError } = await bucket.remove(data.map((file) => `${weddingId}/${file.name}`));
      if (removeError) throw new Error(removeError.message);
    }
  }
}
