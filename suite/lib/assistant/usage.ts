import type { SupabaseClient } from "@supabase/supabase-js";
import type { Usage } from "./provider";

/** Groq's free allowance for one model, per day, shared by every caller of this deployment. */
export const DAILY_TOKENS = 200_000;
/** Room for one more answer: the longest measured, with a long chat behind it, is under 4,000. */
const ANSWER_ROOM = 4_000;

/** Tokens a call spends against the allowance: cached prompt tokens are free. */
export function spent(usage: Pick<Usage, "prompt" | "cached" | "completion">): number {
  return usage.prompt - usage.cached + usage.completion;
}

/** Adds one call's spend to today's count. No account, wedding or words: the call's name, the model, and tokens. */
export async function recordUsage(admin: SupabaseClient, call: string, usage: Usage): Promise<void> {
  const { error } = await admin.rpc("record_assistant_usage", {
    p_call: call,
    p_model: usage.model,
    p_prompt: usage.prompt,
    p_cached: usage.cached,
    p_completion: usage.completion,
  });
  if (error) throw error;
}

/** Whether today's spend on `model` (UTC day, as the provider counts) leaves room for another answer. */
export async function roomToday(admin: SupabaseClient, model: string): Promise<boolean> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await admin.from("assistant_usage").select("prompt_tokens, cached_tokens, completion_tokens").eq("day", today).eq("model", model);
  if (error) throw error;
  const total = data.reduce((sum, row) => sum + spent({ prompt: row.prompt_tokens, cached: row.cached_tokens, completion: row.completion_tokens }), 0);
  return total < DAILY_TOKENS - ANSWER_ROOM;
}
