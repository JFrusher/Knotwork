import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { RsvpStore, SealedAnswer, SubmitResult } from "./store";

/** The migration's error codes: not live, closed, over a cap, too fast. */
const REFUSALS: Record<string, SubmitResult> = { "42501": "gone", "55000": "closed", "54000": "full", "53400": "slow" };

function refusal(error: PostgrestError): SubmitResult | null {
  return REFUSALS[error.code] ?? null;
}

/** Over a caller-scoped client: row-level security and the functions see the real caller. */
export function rsvpStore(client: SupabaseClient): RsvpStore {
  return {
    async linksOf(weddingId) {
      const { data, error } = await client
        .from("rsvp_links")
        .select("link_id, token, share_key, fingerprint, closes_at, accepts_late, published_at")
        .eq("wedding_id", weddingId);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        linkId: row.link_id as string,
        token: row.token as string,
        key: row.share_key as string,
        fingerprint: row.fingerprint as string,
        closesAt: (row.closes_at as string | null) ?? null,
        acceptsLate: row.accepts_late as boolean,
        publishedAt: row.published_at as string,
      }));
    },

    async publish(weddingId, input) {
      const { data, error } = await client
        .rpc("publish_rsvp_link", {
          p_wedding_id: weddingId,
          p_link_id: input.linkId,
          p_share_key: input.key,
          p_ciphertext: input.ciphertext,
          p_iv: input.iv,
          p_fingerprint: input.fingerprint,
          p_closes_at: input.closesAt,
          p_accepts_late: input.acceptsLate,
        })
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const row = data as { token: string; published_at: string };
      return { token: row.token, publishedAt: row.published_at };
    },

    async takeDown(weddingId, linkId) {
      const { error } = await client.rpc("take_down_rsvp_link", { p_wedding_id: weddingId, p_link_id: linkId });
      if (error) throw new Error(error.message);
    },

    async read(token) {
      const { data, error } = await client.rpc("read_rsvp_link", { p_token: token }).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const row = data as { ciphertext: string; iv: string; published_at: string; closes_at: string | null; accepts_late: boolean; closed: boolean };
      return { ciphertext: row.ciphertext, iv: row.iv, publishedAt: row.published_at, closesAt: row.closes_at, acceptsLate: row.accepts_late, closed: row.closed };
    },

    async submit(token, input) {
      const { error } = await client.rpc("submit_rsvp", {
        p_token: token,
        p_response_key: input.responseKey,
        p_ciphertext: input.ciphertext,
        p_iv: input.iv,
        p_proof: input.proof,
      });
      if (!error) return "taken";
      const refused = refusal(error);
      if (refused) return refused;
      throw new Error(error.message);
    },

    async answersOf(weddingId) {
      const { data, error } = await client
        .from("rsvp_responses")
        .select("response_key, link_id, ciphertext, iv, submitted_at, applied_at, late, previous")
        .eq("wedding_id", weddingId);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row): SealedAnswer => ({
        responseKey: row.response_key as string,
        linkId: row.link_id as string,
        ciphertext: row.ciphertext as string,
        iv: row.iv as string,
        submittedAt: row.submitted_at as string,
        appliedAt: (row.applied_at as string | null) ?? null,
        late: row.late as boolean,
        previous: (row.previous as Array<{ ciphertext: string; iv: string; submitted_at: string; link_id: string }>).map((p) => ({
          ciphertext: p.ciphertext,
          iv: p.iv,
          submittedAt: p.submitted_at,
          linkId: p.link_id,
        })),
      }));
    },

    async markApplied(weddingId, answers) {
      const { data, error } = await client.rpc("mark_rsvp_applied", {
        p_wedding_id: weddingId,
        p_keys: answers.map((a) => a.responseKey),
        p_submitted: answers.map((a) => a.submittedAt),
      });
      if (error) throw new Error(error.message);
      return data as number;
    },

    async clear(weddingId, answers) {
      const { data, error } = await client.rpc("clear_rsvp_answers", {
        p_wedding_id: weddingId,
        p_keys: answers.map((a) => a.responseKey),
        p_submitted: answers.map((a) => a.submittedAt),
      });
      if (error) throw new Error(error.message);
      return data as number;
    },
  };
}

/** The daily sweep's part: links and answers that have run out, deleted. Over the admin client only. */
export async function sweepRsvp(admin: SupabaseClient): Promise<number> {
  const { data, error } = await admin.rpc("sweep_rsvp");
  if (error) throw new Error(error.message);
  return data as number;
}
