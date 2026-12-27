import type { SupabaseClient } from "@supabase/supabase-js";

export type PartnerPage = "venue" | "card";
export interface Counts {
  opened: number;
  used: number;
}

/** The owner's own two numbers for the last 30 days, today among them. */
export async function lastThirtyDays(client: SupabaseClient, owner: string, page: PartnerPage): Promise<Counts> {
  const from = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await client.from("partner_counts").select("opened, used").eq("owner", owner).eq("page", page).gte("day", from);
  if (error) throw new Error(error.message);
  return (data as Counts[]).reduce((sum, day) => ({ opened: sum.opened + day.opened, used: sum.used + day.used }), { opened: 0, used: 0 });
}
