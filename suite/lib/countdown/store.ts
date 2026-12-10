import type { SupabaseClient } from "@supabase/supabase-js";

/** Opt-in rows live in `countdown_emails`: a row is consent, no row is none. Service-role client only. */

export async function countdownOn(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.from("countdown_emails").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data !== null;
}

export async function setCountdown(admin: SupabaseClient, userId: string, on: boolean): Promise<void> {
  const { error } = on
    ? await admin.from("countdown_emails").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true })
    : await admin.from("countdown_emails").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** The one-click link: whoever holds the token turns that account's emails off. False if it matched nothing. */
export async function unsubscribe(admin: SupabaseClient, token: string): Promise<boolean> {
  const { data, error } = await admin.from("countdown_emails").delete().eq("token", token).select("user_id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

export interface Subscriber {
  userId: string;
  token: string;
  lastMilestone: number | null;
  lastScope: string | null;
}

// shortcut: one page of 1000 subscribers, then the cron must page; upgrade when opt-ins near that.
export async function subscribers(admin: SupabaseClient): Promise<Subscriber[]> {
  const { data, error } = await admin.from("countdown_emails").select("user_id, token, last_milestone, last_scope").limit(1000);
  if (error) throw new Error(error.message);
  return data.map((r) => ({ userId: r.user_id as string, token: r.token as string, lastMilestone: (r.last_milestone as number | null) ?? null, lastScope: (r.last_scope as string | null) ?? null }));
}

export async function markSent(admin: SupabaseClient, userId: string, milestone: number, scope: string): Promise<void> {
  const { error } = await admin.from("countdown_emails").update({ last_milestone: milestone, last_scope: scope }).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** The wedding this account is one of the couple on (a planner has none of their own, so no emails). Null if none. */
export async function weddingOf(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await admin.from("wedding_members").select("wedding_id").eq("user_id", userId).eq("role", "partner").maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.wedding_id as string | undefined) ?? null;
}

/** Whether this consent (same token) still stands: an unsubscribe since the list was read must stop the send. */
export async function stillOn(admin: SupabaseClient, token: string): Promise<boolean> {
  const { data, error } = await admin.from("countdown_emails").select("user_id").eq("token", token).maybeSingle();
  if (error) throw new Error(error.message);
  return data !== null;
}
