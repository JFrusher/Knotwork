import type { SupabaseClient } from "@supabase/supabase-js";
import type { SiteStore } from "./store";

/** Over a caller-scoped client: row-level security and the functions see the real caller. */
export function siteStore(client: SupabaseClient): SiteStore {
  return {
    async linkOf(weddingId) {
      const { data, error } = await client.from("site_links").select("token, share_key, fingerprint, photo_id, published_at").eq("wedding_id", weddingId).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        token: data.token as string,
        key: data.share_key as string,
        fingerprint: data.fingerprint as string,
        photoId: (data.photo_id as string | null) ?? null,
        publishedAt: data.published_at as string,
      };
    },

    async publish(weddingId, input) {
      const { data, error } = await client
        .rpc("publish_site_link", {
          p_wedding_id: weddingId,
          p_share_key: input.key,
          p_ciphertext: input.ciphertext,
          p_iv: input.iv,
          p_fingerprint: input.fingerprint,
          p_photo_id: input.photo?.id ?? null,
          p_photo: input.photo?.sealed?.ciphertext ?? null,
          p_photo_iv: input.photo?.sealed?.iv ?? null,
          p_token: input.token,
        })
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const row = data as { token: string; published_at: string };
      return { token: row.token, publishedAt: row.published_at };
    },

    async takeDown(weddingId) {
      const { error } = await client.rpc("take_down_site_link", { p_wedding_id: weddingId });
      if (error) throw new Error(error.message);
    },

    async read(token) {
      const { data, error } = await client.rpc("read_site_link", { p_token: token }).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const row = data as { ciphertext: string; iv: string; has_photo: boolean };
      return { ciphertext: row.ciphertext, iv: row.iv, hasPhoto: row.has_photo };
    },

    async readPhoto(token) {
      const { data, error } = await client.rpc("read_site_photo", { p_token: token }).maybeSingle();
      if (error) throw new Error(error.message);
      return (data as { ciphertext: string; iv: string } | null) ?? null;
    },
  };
}

/** The daily sweep's part: websites that have run out, deleted. Over the admin client only. */
export async function sweepSiteLinks(admin: SupabaseClient): Promise<number> {
  const { data, error } = await admin.rpc("sweep_site_links");
  if (error) throw new Error(error.message);
  return data as number;
}
