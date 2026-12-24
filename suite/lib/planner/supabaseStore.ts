import type { SupabaseClient } from "@supabase/supabase-js";
import { clientSchema, type Client } from "./clients";
import type { ClientStore } from "./store";

/**
 * The planner_clients table through the signed-in account's own session:
 * row-level security keeps each account to its own, and the owner is named in
 * every query besides.
 */
export function clientStore(client: SupabaseClient): ClientStore {
  return {
    async list(owner) {
      const { data, error } = await client
        .from("planner_clients")
        .select("id, wedding_id, version, content")
        .eq("owner", owner)
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      // An account can write its own rows without the route, so what comes back is checked too.
      return (data ?? []).map((row): Client => clientSchema.parse({ id: row.id, weddingId: row.wedding_id, version: row.version, content: row.content }));
    },
    async save(owner, record) {
      const version = record.version + 1;
      const row = { wedding_id: record.weddingId, content: record.content, version };
      const table = client.from("planner_clients");
      const { data, error } = await (record.version === 0
        ? table.insert({ id: record.id, owner, ...row })
        : table.update(row).eq("owner", owner).eq("id", record.id).eq("version", record.version)
      ).select("id");
      // A unique violation: another tab added it, or one for this wedding, first.
      if (error && error.code !== "23505") throw new Error(error.message);
      return data?.length ? { ...record, version } : null;
    },
    async remove(owner, id, version) {
      const { data, error } = await client.from("planner_clients").delete().eq("owner", owner).eq("id", id).eq("version", version).select("id");
      if (error) throw new Error(error.message);
      return (data ?? []).length > 0;
    },
  };
}
