import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { NotOnWedding, type DocumentRecord, type DocumentStore, type SaveResult } from "./store";
import { removeWeddingFiles } from "./weddingFiles";

/**
 * How many abandoned weddings one sweep will remove.
 *
 * Bounded so a first run against a long-neglected database cannot time out the
 * function that calls it; the sweep runs daily and catches up.
 */
const SWEEP_BATCH = 100;

/**
 * The Postgres implementation, over a caller-scoped client — same reasoning
 * as `lib/accounts/supabaseStore.ts`: RLS and save_wedding_document() both
 * need to see the real caller via `auth.uid()`, from this client's own
 * session, not a service-role client shared across every request.
 */
export function documentStore(client: SupabaseClient): DocumentStore {
  const store: DocumentStore = {
    async getDocument(weddingId, unlessVersion) {
      let query = client
        .from("wedding_documents")
        .select("wedding_id, document, version, updated_at")
        .eq("wedding_id", weddingId);
      if (unlessVersion !== undefined) query = query.neq("version", unlessVersion);
      const { data, error } = await query.maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        weddingId: data.wedding_id as string,
        document: data.document,
        version: data.version as number,
        updatedAt: data.updated_at as string,
      };
    },

    async eventOf(weddingId) {
      const { data, error } = await client
        .from("wedding_documents")
        .select("event:document->event, updated_at")
        .eq("wedding_id", weddingId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return { event: (data as { event: unknown }).event, updatedAt: data.updated_at as string };
    },

    async saveDocument(weddingId, document, expectedVersion, savedBy): Promise<SaveResult> {
      const args = { p_wedding_id: weddingId, p_document: document, p_expected_version: expectedVersion };
      // savedBy: the connector's service-role client saving for the person who let Claude in.
      // The RPC also returns the whole document; ask only for the columns used so an accepted save does not ship it back.
      const { data, error } = await (savedBy
        ? client.rpc("save_wedding_document_as", { p_user_id: savedBy, ...args })
        : client.rpc("save_wedding_document", args)
      )
        .select("accepted, version, updated_at")
        .single();
      // 42501: the RPC's own membership check, so the route need not look first.
      if (error?.code === "42501") throw new NotOnWedding();
      if (error) throw new Error(error.message);
      const row = data as { accepted: boolean; version: number; updated_at: string | null };
      if (!row.accepted) {
        // Rejected: the caller needs what it lost to, so read the current document.
        const current = await store.getDocument(weddingId);
        if (!current) throw new Error("A rejected save left no document to return");
        return { accepted: false, record: current };
      }
      const record: DocumentRecord = {
        weddingId,
        document,
        version: row.version,
        updatedAt: row.updated_at ?? new Date(0).toISOString(),
      };
      return { accepted: true, record };
    },

    async history(weddingId, limit) {
      // The member's own session: row-level security lets a wedding's members
      // read its history, and nobody else.
      const { data, error } = await client
        .from("wedding_document_history")
        .select("id, saved_at, saved_by")
        .eq("wedding_id", weddingId)
        .order("saved_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id as string,
        savedAt: row.saved_at as string,
        savedBy: (row.saved_by as string | null) ?? null,
      }));
    },

    async historyDocument(weddingId, id) {
      const { data, error } = await client
        .from("wedding_document_history")
        .select("document")
        .eq("wedding_id", weddingId)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.document ?? null;
    },

    async staleWeddings(before) {
      // wedding_documents rows are created lazily, on first save (see this
      // migration's own comment on the `version` column) — a wedding that was
      // created and invited to but never opened has no row there at all, so a
      // query against wedding_documents alone can never see it, no matter how
      // old it gets. PostgREST has no way to express "coalesce the joined
      // table's updated_at with the parent's created_at" as a single filtered
      // query (a filter on an embedded resource's column filters which child
      // rows come back, not which parent rows do), so this runs as two
      // queries and merges them here instead: one for weddings with an old
      // document, one for weddings old enough to be stale that never got a
      // document at all (found by embedding wedding_documents and keeping
      // only the rows where it came back null — a genuine left join, since
      // this query applies no filter to the embedded side).
      const documentsResult = await client
        .from("wedding_documents")
        .select("wedding_id, updated_at")
        .lt("updated_at", before)
        .order("updated_at", { ascending: true })
        .limit(SWEEP_BATCH);
      if (documentsResult.error) throw new Error(documentsResult.error.message);

      const byDocument = (documentsResult.data ?? []).map((row) => ({
        id: row.wedding_id as string,
        cutoff: row.updated_at as string,
      }));

      // The oldest weddings are mostly ones with documents, so a page is read
      // at a time until a batch of document-less ones is found: limiting first
      // and filtering after would never get past a hundred active old weddings.
      const documentless: { id: string; cutoff: string }[] = [];
      for (let from = 0; documentless.length < SWEEP_BATCH; from += SWEEP_BATCH) {
        const { data, error } = await client
          .from("account_weddings")
          .select("id, created_at, wedding_documents(wedding_id)")
          .lt("created_at", before)
          .order("created_at", { ascending: true })
          .range(from, from + SWEEP_BATCH - 1);
        if (error) throw new Error(error.message);
        const page = data ?? [];
        for (const row of page) {
          if (row.wedding_documents === null) documentless.push({ id: row.id as string, cutoff: row.created_at as string });
        }
        if (page.length < SWEEP_BATCH) break;
      }

      const seen = new Set<string>();
      const merged: { id: string; cutoff: string }[] = [];
      for (const candidate of [...byDocument, ...documentless]) {
        if (!seen.has(candidate.id)) {
          seen.add(candidate.id);
          merged.push(candidate);
        }
      }

      return merged
        .sort((a, b) => a.cutoff.localeCompare(b.cutoff))
        .slice(0, SWEEP_BATCH)
        .map((candidate) => candidate.id);
    },

    async deleteWedding(weddingId) {
      // Deletes account_weddings, not just wedding_documents: wedding_documents
      // and wedding_document_history both cascade from account_weddings (`on
      // delete cascade`, supabase/migrations/20260903000001_wedding_documents.sql),
      // and wedding_members does too (20260902000001_accounts.sql) — this is
      // what actually retires the whole wedding, not just its document.
      // Files first: if this fails the wedding is still there for tomorrow's
      // sweep, whereas a wedding deleted first would leave its files unreachable.
      await removeWeddingFiles(client, weddingId);
      const { error } = await client.from("account_weddings").delete().eq("id", weddingId);
      if (error) throw new Error(error.message);
    },
  };
  return store;
}

let adminClient: SupabaseClient | null = null;

/**
 * A service-role client, for the retention sweep only.
 *
 * `documentStore(client)` is generic over any `SupabaseClient` — the normal
 * app routes pass it a caller-scoped client so RLS applies, but the sweep has
 * to see every wedding, not just one account's, so it gets this one instead.
 * A 5-second fetch timeout, because a paused Supabase project must fail fast,
 * not hang.
 */
export function adminDocumentsClient(): SupabaseClient | null {
  if (adminClient) return adminClient;
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env();
  if (!url || !key) return null;
  adminClient = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(5000) }),
    },
  });
  return adminClient;
}
