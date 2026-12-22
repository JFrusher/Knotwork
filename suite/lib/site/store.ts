/**
 * Where a wedding's website is published: one real implementation over the
 * site link migration's functions (supabaseStore.ts), and an in-memory one for
 * the routes' tests. The rules are the database's, proved in migrations.test.ts.
 */

interface Sealed {
  ciphertext: string;
  iv: string;
}

export interface SiteLink {
  token: string;
  /** The link's key, as it travels after the `#`. Members only. */
  key: string;
  fingerprint: string;
  /** Which of the couple's photos is published with it. */
  photoId: string | null;
  publishedAt: string;
}

export interface PublishSite extends Sealed {
  key: string;
  fingerprint: string;
  /** Null for no photo; `sealed` null to keep the one already published. */
  photo: { id: string; sealed: Sealed | null } | null;
  /** Null when the couple press Publish; to refresh, the token of the site that is out, and only that one. */
  token: string | null;
}

export interface SiteStore {
  linkOf(weddingId: string): Promise<SiteLink | null>;
  /** Null when the site is already published under a different key, or the one to refresh is gone. */
  publish(weddingId: string, input: PublishSite): Promise<{ token: string; publishedAt: string } | null>;
  takeDown(weddingId: string): Promise<void>;
  /** Null for no such link, or one that has run out. */
  read(token: string): Promise<(Sealed & { hasPhoto: boolean }) | null>;
  readPhoto(token: string): Promise<Sealed | null>;
}

export function memoryStore(): SiteStore {
  const sites = new Map<string, SiteLink & Sealed & { photo: Sealed | null }>();
  const byToken = (token: string) => [...sites.values()].find((site) => site.token === token);
  return {
    async linkOf(weddingId) {
      const site = sites.get(weddingId);
      return site ? { token: site.token, key: site.key, fingerprint: site.fingerprint, photoId: site.photoId, publishedAt: site.publishedAt } : null;
    },
    async publish(weddingId, { photo, token: refreshing, ...input }) {
      const held = sites.get(weddingId);
      if (held && held.key !== input.key) return null;
      if (refreshing && held?.token !== refreshing) return null;
      if (photo && !photo.sealed && held?.photoId !== photo.id) throw new Error("that photo is not here");
      const publishedAt = new Date().toISOString();
      const token = held?.token ?? crypto.randomUUID().replace(/-/g, "");
      sites.set(weddingId, { ...input, token, publishedAt, photoId: photo?.id ?? null, photo: photo ? (photo.sealed ?? held!.photo) : null });
      return { token, publishedAt };
    },
    async takeDown(weddingId) {
      sites.delete(weddingId);
    },
    async read(token) {
      const site = byToken(token);
      return site ? { ciphertext: site.ciphertext, iv: site.iv, hasPhoto: site.photo !== null } : null;
    },
    async readPhoto(token) {
      return byToken(token)?.photo ?? null;
    },
  };
}
