import { z } from "zod";

const base64 = /^[A-Za-z0-9+/]*={0,2}$/;
const weddingId = z.uuid("That is not a wedding.");
const linkId = z.string().min(1).max(100);
const responseKey = z.string().min(1).max(100);

/** The sealed form is the largest thing here; a ceiling, not a target. */
const MAX_FORM = 400_000;
/** One household's answers; the migration holds the same ceiling. */
export const MAX_ANSWER = 60_000;

export const publishSchema = z.strictObject({
  weddingId,
  linkId,
  // 32 bytes, base64url, unpadded — as the guest link's.
  key: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "That is not a link key."),
  ciphertext: z.string().min(1).max(MAX_FORM).regex(base64, "That is not sealed."),
  iv: z.string().min(1).max(32).regex(base64, "That is not sealed."),
  fingerprint: z.string().min(1).max(64),
  /** The reply-by moment, or null for none. */
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  acceptsLate: z.boolean(),
});

export const takeDownSchema = z.strictObject({ weddingId, linkId });

/** 128 bits, hex: what `publish_rsvp_link` makes. */
export const tokenSchema = z.string().regex(/^[0-9a-f]{32}$/, "That is not an RSVP link.");

/** A guest's answer, sealed in their browser with the link's key. */
export const submitSchema = z.strictObject({
  responseKey,
  ciphertext: z.string().min(1).max(MAX_ANSWER).regex(base64, "That is not sealed."),
  iv: z.string().min(1).max(32).regex(base64, "That is not sealed."),
  /** sha256(key:token) in hex: shows the sender holds the whole link, not just its path. */
  proof: z.string().regex(/^[0-9a-f]{64}$/, "That is not this link."),
});

/** Answers named with the moment the couple read them, so one replaced since is left alone. */
const versions = z.array(z.strictObject({ responseKey, submittedAt: z.iso.datetime({ offset: true }) })).min(1).max(1500);

/** Answers now in the document. */
export const appliedSchema = z.strictObject({ weddingId, answers: versions });

/** Answers the couple deleted. */
export const clearSchema = z.strictObject({ weddingId, answers: versions });

/** What a sender shows to prove they hold the whole link: sha256(key:token) in hex. The server holds the key and checks it. */
export async function proofOf(key: string, token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${key}:${token}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
