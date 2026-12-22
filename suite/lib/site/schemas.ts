import { z } from "zod";

const base64 = /^[A-Za-z0-9+/]*={0,2}$/;
const weddingId = z.uuid("That is not a wedding.");
const iv = z.string().min(1).max(32).regex(base64, "That is not sealed.");

/** Ceilings, not targets; the migration holds the same ones. */
const MAX_PAGE = 400_000;
const MAX_PHOTO = 700_000;

/** 128 bits, hex: what `publish_site_link` makes. */
export const tokenSchema = z.string().regex(/^[0-9a-f]{32}$/, "That is not a website link.");

export const publishSchema = z.strictObject({
  weddingId,
  // 32 bytes, base64url, unpadded: as the guest link's.
  key: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "That is not a link key."),
  ciphertext: z.string().min(1).max(MAX_PAGE, "There are too many words on the site to publish it. Shorten a section.").regex(base64, "That is not sealed."),
  iv,
  fingerprint: z.string().min(1).max(64),
  /** Null for no photo; `sealed` null to keep the one already published. */
  photo: z
    .strictObject({
      id: z.string().min(1).max(100),
      sealed: z.strictObject({ ciphertext: z.string().min(1).max(MAX_PHOTO).regex(base64, "That is not sealed."), iv }).nullable(),
    })
    .nullable(),
  /** The site to refresh; null to publish one that may not be out yet. */
  token: tokenSchema.nullable(),
});

export const takeDownSchema = z.strictObject({ weddingId });
