import { expect, test, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { documentStore } from "./supabaseStore";
import { NotOnWedding } from "./store";

/**
 * A fake Supabase query builder, just enough of the fluent chain
 * `.from(table).select(...).lt(...).order(...).limit(...)` uses. Awaiting it
 * (the `then`) resolves to whatever `result` this table was built with — the
 * same shape supabase-js's PostgrestFilterBuilder resolves to.
 */
function tableResult(result: { data: unknown; error: null }) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "lt", "order", "limit", "range", "eq", "neq"]) {
    builder[method] = vi.fn(() => builder);
  }
  builder.then = (resolve: (value: typeof result) => void) => resolve(result);
  return builder;
}

/**
 * documentStore()'s staleWeddings can't be exercised through memoryStore —
 * that fake has no concept of a wedding that exists but has never had a
 * document saved, which is exactly the case this method has to catch (see
 * store.ts's staleWeddings doc comment). PostgREST also can't express the
 * needed "coalesce across a left join" as a single filtered query, so the
 * real implementation runs queries and merges them in TypeScript — this
 * test verifies that merge directly, against fake per-table responses, since
 * there is no PGlite-backed PostgREST wire protocol available to run the
 * real queries against in this suite (PGlite's migrations tests only ever
 * execute raw SQL, never a supabase-js call).
 */
function fakeClient(tables: Record<string, ReturnType<typeof tableResult>>): SupabaseClient {
  return {
    from: vi.fn((table: string) => tables[table]),
  } as unknown as SupabaseClient;
}

test("staleWeddings includes a wedding with an old document", async () => {
  const client = fakeClient({
    wedding_documents: tableResult({
      data: [{ wedding_id: "has-old-doc", updated_at: "2020-01-01T00:00:00.000Z" }],
      error: null,
    }),
    account_weddings: tableResult({ data: [], error: null }),
  });

  const ids = await documentStore(client).staleWeddings("2024-01-01T00:00:00.000Z");
  expect(ids).toEqual(["has-old-doc"]);
});

test("staleWeddings catches an old wedding that never got a document at all", async () => {
  const client = fakeClient({
    wedding_documents: tableResult({ data: [], error: null }),
    account_weddings: tableResult({
      data: [
        // Never opened/synced: the left-joined embed comes back null.
        { id: "never-opened", created_at: "2020-01-01T00:00:00.000Z", wedding_documents: null },
      ],
      error: null,
    }),
  });

  const ids = await documentStore(client).staleWeddings("2024-01-01T00:00:00.000Z");
  expect(ids).toEqual(["never-opened"]);
});

test("staleWeddings does not flag an old-enough account_weddings row that already has a document", async () => {
  // account_weddings.created_at can be older than the cutoff even for an
  // actively-used wedding — the document's own updated_at is what matters
  // once one exists, so the documentless branch must not also catch it.
  const client = fakeClient({
    wedding_documents: tableResult({ data: [], error: null }),
    account_weddings: tableResult({
      data: [
        {
          id: "old-account-recent-doc",
          created_at: "2020-01-01T00:00:00.000Z",
          wedding_documents: { wedding_id: "old-account-recent-doc" },
        },
      ],
      error: null,
    }),
  });

  const ids = await documentStore(client).staleWeddings("2024-01-01T00:00:00.000Z");
  expect(ids).toEqual([]);
});

test("staleWeddings merges both cases, deduped, oldest first", async () => {
  const client = fakeClient({
    wedding_documents: tableResult({
      data: [{ wedding_id: "middle", updated_at: "2022-01-01T00:00:00.000Z" }],
      error: null,
    }),
    account_weddings: tableResult({
      data: [
        { id: "oldest", created_at: "2019-01-01T00:00:00.000Z", wedding_documents: null },
        // Same id could in principle appear from both angles in a stranger
        // schema; the dedupe just needs to keep exactly one copy.
        { id: "middle", created_at: "2021-06-01T00:00:00.000Z", wedding_documents: { wedding_id: "middle" } },
      ],
      error: null,
    }),
  });

  const ids = await documentStore(client).staleWeddings("2024-01-01T00:00:00.000Z");
  expect(ids).toEqual(["oldest", "middle"]);
});

test("staleWeddings reads past a first page of old weddings that all have documents", async () => {
  // The oldest hundred are active weddings; the never-opened one is on page two.
  const active = Array.from({ length: 100 }, (_, i) => ({
    id: `active-${i}`,
    created_at: "2019-01-01T00:00:00.000Z",
    wedding_documents: { wedding_id: `active-${i}` },
  }));
  const pages = [
    { data: active, error: null },
    { data: [{ id: "never-opened", created_at: "2020-01-01T00:00:00.000Z", wedding_documents: null }], error: null },
  ];
  const weddings = tableResult({ data: [], error: null });
  weddings.range = vi.fn(() => ({ then: (resolve: (value: unknown) => void) => resolve(pages.shift()) }));
  const client = fakeClient({ wedding_documents: tableResult({ data: [], error: null }), account_weddings: weddings });

  expect(await documentStore(client).staleWeddings("2024-01-01T00:00:00.000Z")).toEqual(["never-opened"]);
  expect(weddings.range).toHaveBeenNthCalledWith(2, 100, 199);
});

test("deleteWedding removes the wedding's files before its row", async () => {
  const calls: string[] = [];
  const bucket = {
    list: vi.fn(async () => ({ data: calls.includes("remove") ? [] : [{ name: "font-1" }], error: null })),
    remove: vi.fn(async (paths: string[]) => (calls.push("remove"), { error: null, paths })),
  };
  const client = {
    storage: { from: () => bucket },
    from: () => ({ delete: () => ({ eq: async () => (calls.push("row"), { error: null }) }) }),
  } as unknown as SupabaseClient;

  await documentStore(client).deleteWedding("w1");
  expect(bucket.remove).toHaveBeenCalledWith(["w1/font-1"]);
  expect(calls).toEqual(["remove", "row"]);
});

test("a wedding whose files will not go keeps its row, to be tried again", async () => {
  const row = vi.fn();
  const client = {
    storage: { from: () => ({ list: async () => ({ data: null, error: { message: "storage down" } }) }) },
    from: row,
  } as unknown as SupabaseClient;

  await expect(documentStore(client).deleteWedding("w1")).rejects.toThrow("storage down");
  expect(row).not.toHaveBeenCalled();
});

/** rpc(...).select(columns).single(), recording the columns asked for. */
function rpcClient(row: unknown, tables: Record<string, ReturnType<typeof tableResult>> = {}) {
  const select = vi.fn(() => ({ single: async () => ({ data: row, error: null }) }));
  const client = { rpc: vi.fn(() => ({ select })), from: vi.fn((table: string) => tables[table]) } as unknown as SupabaseClient;
  return { client, select };
}

test("an accepted save asks the RPC for the version only, not the document back", async () => {
  const { client, select } = rpcClient({ accepted: true, version: 4, updated_at: "2026-01-01T00:00:00.000Z" });
  const result = await documentStore(client).saveDocument("w1", { event: {} }, 3);
  expect(select).toHaveBeenCalledWith("accepted, version, updated_at");
  expect(result).toEqual({
    accepted: true,
    record: { weddingId: "w1", document: { event: {} }, version: 4, updatedAt: "2026-01-01T00:00:00.000Z" },
  });
});

test("a rejected save returns the current document, read separately", async () => {
  const current = { wedding_id: "w1", document: { event: { name: "theirs" } }, version: 5, updated_at: "2026-01-02T00:00:00.000Z" };
  const { client } = rpcClient(
    { accepted: false, version: 5, updated_at: current.updated_at },
    { wedding_documents: tableResult({ data: current, error: null }) },
  );
  // maybeSingle() on the fake builder resolves the same data
  (client.from("wedding_documents") as unknown as Record<string, unknown>).maybeSingle = async () => ({ data: current, error: null });
  const result = await documentStore(client).saveDocument("w1", { event: {} }, 3);
  expect(result.accepted).toBe(false);
  expect(result.record).toEqual({ weddingId: "w1", document: current.document, version: 5, updatedAt: current.updated_at });
});

test("getDocument with a known version filters that version out in the query", async () => {
  const table = tableResult({ data: null, error: null });
  (table as Record<string, unknown>).maybeSingle = async () => ({ data: null, error: null });
  const client = fakeClient({ wedding_documents: table });
  expect(await documentStore(client).getDocument("w1", 7)).toBeNull();
  expect(table.neq).toHaveBeenCalledWith("version", 7);
});

test("eventOf reads only the event part of the document", async () => {
  const table = tableResult({ data: null, error: null });
  (table as Record<string, unknown>).maybeSingle = async () => ({ data: { event: { coupleNames: "A & B" }, updated_at: "2026-01-01T00:00:00.000Z" }, error: null });
  const client = fakeClient({ wedding_documents: table });
  expect(await documentStore(client).eventOf("w1")).toEqual({ event: { coupleNames: "A & B" }, updatedAt: "2026-01-01T00:00:00.000Z" });
  expect(table.select).toHaveBeenCalledWith("event:document->event, updated_at");
});

test("a save refused by the RPC's membership check becomes NotOnWedding", async () => {
  const select = vi.fn(() => ({ single: async () => ({ data: null, error: { code: "42501", message: "not a member of that wedding" } }) }));
  const client = { rpc: vi.fn(() => ({ select })) } as unknown as SupabaseClient;
  await expect(documentStore(client).saveDocument("w1", {}, 0)).rejects.toBeInstanceOf(NotOnWedding);
});
