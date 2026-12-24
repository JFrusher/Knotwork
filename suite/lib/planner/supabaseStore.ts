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
        .select("id, wedding_id, content")
        .eq("owner", owner)
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      // An account can write its own rows without the route, so what comes back is checked too.
      return (data ?? []).map((row): Client => clientSchema.parse({ id: row.id, weddingId: row.wedding_id, content: row.content }));
    },
    async save(owner, record) {
      const { error } = await client
        .from("planner_clients")
        .upsert({ id: record.id, owner, wedding_id: record.weddingId, content: record.content });
      if (error) throw new Error(error.message);
    },
    async remove(owner, id) {
      const { data, error } = await client.from("planner_clients").delete().eq("owner", owner).eq("id", id).select("id");
      if (error) throw new Error(error.message);
      return (data ?? []).length > 0;
    },
  };
}
