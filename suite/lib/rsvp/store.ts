/**
 * Where RSVP links and answers live: one real implementation over the RSVP
 * migration's functions (supabaseStore.ts), and an in-memory one for the
 * routes' tests. The rules — members publish; a token and key that never
 * change once published; a deadline the server enforces; links and answers
 * that end the day after the wedding — are the database's, proved in
 * migrations.test.ts.
 */

import { proofOf } from "./schemas";

export interface RsvpLink {
  linkId: string;
  token: string;
  /** The link's key, as it travels after the `#`. Members only. */
  key: string;
  fingerprint: string;
  closesAt: string | null;
  acceptsLate: boolean;
  publishedAt: string;
}

export interface PublishLink {
  linkId: string;
  key: string;
  ciphertext: string;
  iv: string;
  fingerprint: string;
  closesAt: string | null;
  acceptsLate: boolean;
}

/** What a guest's link fetches: the sealed form, and where it stands. */
export interface SealedForm {
  ciphertext: string;
  iv: string;
  publishedAt: string;
  closesAt: string | null;
  acceptsLate: boolean;
  closed: boolean;
}

/** One sealed answer, for the couple's browser to open. */
export interface SealedAnswer {
  responseKey: string;
  linkId: string;
  ciphertext: string;
  iv: string;
  submittedAt: string;
  appliedAt: string | null;
  late: boolean;
  /** Earlier answers from the same guest, newest first. */
  previous: Array<{ ciphertext: string; iv: string; submittedAt: string; linkId: string }>;
}

export type SubmitResult = "taken" | "closed" | "gone" | "full" | "slow";

export interface RsvpStore {
  linksOf(weddingId: string): Promise<RsvpLink[]>;
  /** Null when this link is already published under a different key. */
  publish(weddingId: string, input: PublishLink): Promise<{ token: string; publishedAt: string } | null>;
  takeDown(weddingId: string, linkId: string): Promise<void>;
  /** Null for no such link, or one that has run out. */
  read(token: string): Promise<SealedForm | null>;
  submit(token: string, input: { responseKey: string; ciphertext: string; iv: string; proof: string }): Promise<SubmitResult>;
  /** For members. */
  answersOf(weddingId: string): Promise<SealedAnswer[]>;
  /** How many were marked: fewer than sent means some were replaced meanwhile, or are gone. */
  markApplied(weddingId: string, answers: Array<{ responseKey: string; submittedAt: string }>): Promise<number>;
  /** How many were deleted: fewer than sent means some were replaced meanwhile, or are gone. */
  clear(weddingId: string, answers: Array<{ responseKey: string; submittedAt: string }>): Promise<number>;
}

export function memoryStore(): RsvpStore {
  const links = new Map<string, RsvpLink & { weddingId: string; ciphertext: string; iv: string }>();
  const answers = new Map<string, SealedAnswer & { weddingId: string }>();
  const id = (weddingId: string, linkId: string) => `${weddingId}/${linkId}`;
  const byToken = (token: string) => [...links.values()].find((entry) => entry.token === token);
  return {
    async linksOf(weddingId) {
      return [...links.values()]
        .filter((link) => link.weddingId === weddingId)
        .map(({ linkId, token, key, fingerprint, closesAt, acceptsLate, publishedAt }) => ({ linkId, token, key, fingerprint, closesAt, acceptsLate, publishedAt }));
    },
    async publish(weddingId, input) {
      const held = links.get(id(weddingId, input.linkId));
      if (held && held.key !== input.key) return null;
      const publishedAt = new Date().toISOString();
      const token = held?.token ?? crypto.randomUUID().replace(/-/g, "");
      links.set(id(weddingId, input.linkId), { weddingId, token, publishedAt, ...input });
      return { token, publishedAt };
    },
    async takeDown(weddingId, linkId) {
      links.delete(id(weddingId, linkId));
    },
    async read(token) {
      const link = byToken(token);
      if (!link) return null;
      const closed = link.closesAt !== null && Date.now() >= Date.parse(link.closesAt) && !link.acceptsLate;
      return { ciphertext: link.ciphertext, iv: link.iv, publishedAt: link.publishedAt, closesAt: link.closesAt, acceptsLate: link.acceptsLate, closed };
    },
    async submit(token, input) {
      const link = byToken(token);
      if (!link) return "gone";
      if (input.proof !== (await proofOf(link.key, token))) return "gone";
      const late = link.closesAt !== null && Date.now() >= Date.parse(link.closesAt);
      if (late && !link.acceptsLate) return "closed";
      const key = id(link.weddingId, input.responseKey);
      const held = answers.get(key);
      answers.set(key, {
        weddingId: link.weddingId,
        responseKey: input.responseKey,
        linkId: link.linkId,
        ciphertext: input.ciphertext,
        iv: input.iv,
        submittedAt: new Date().toISOString(),
        appliedAt: null,
        late,
        previous: held ? [{ ciphertext: held.ciphertext, iv: held.iv, submittedAt: held.submittedAt, linkId: held.linkId }, ...held.previous].slice(0, 5) : [],
      });
      return "taken";
    },
    async answersOf(weddingId) {
      return [...answers.values()].filter((a) => a.weddingId === weddingId).map(({ weddingId: _, ...answer }) => answer);
    },
    async markApplied(weddingId, applied) {
      let marked = 0;
      for (const { responseKey, submittedAt } of applied) {
        const held = answers.get(id(weddingId, responseKey));
        if (held && Date.parse(held.submittedAt) === Date.parse(submittedAt)) {
          held.appliedAt = new Date().toISOString();
          marked++;
        }
      }
      return marked;
    },
    async clear(weddingId, cleared) {
      let deleted = 0;
      for (const { responseKey, submittedAt } of cleared) {
        const held = answers.get(id(weddingId, responseKey));
        if (held && Date.parse(held.submittedAt) === Date.parse(submittedAt)) {
          answers.delete(id(weddingId, responseKey));
          deleted++;
        }
      }
      return deleted;
    },
  };
}
