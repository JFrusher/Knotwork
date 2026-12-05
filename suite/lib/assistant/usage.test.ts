// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recordUsage, roomToday, spent } from "./usage";

/** A client whose one table read returns `rows`, and which records the rpc it was asked for. */
function client(rows: Array<{ prompt_tokens: number; cached_tokens: number; completion_tokens: number }>) {
  const filters: Array<[string, string]> = [];
  const query = { select: () => query, eq: (column: string, value: string) => (filters.push([column, value]), query), then: (done: (r: unknown) => void) => done({ data: rows, error: null }) };
  const rpc = vi.fn(async () => ({ error: null }));
  return { admin: { from: () => query, rpc } as unknown as SupabaseClient, filters, rpc };
}

describe("Charis's daily count", () => {
  it("counts what the allowance counts: cached prompt tokens are free", () => {
    expect(spent({ prompt: 2000, cached: 500, completion: 200 })).toBe(1700);
  });

  it("leaves room while today's model total is under the allowance less one answer", async () => {
    const { admin, filters } = client([{ prompt_tokens: 150_000, cached_tokens: 10_000, completion_tokens: 40_000 }]);
    expect(await roomToday(admin, "big-model")).toBe(true);
    expect(filters).toEqual([["day", new Date().toISOString().slice(0, 10)], ["model", "big-model"]]);
    const full = client([{ prompt_tokens: 160_000, cached_tokens: 0, completion_tokens: 37_000 }]);
    expect(await roomToday(full.admin, "big-model")).toBe(false);
  });

  it("records a call as its name, model and tokens only", async () => {
    const { admin, rpc } = client([]);
    await recordUsage(admin, "money", { model: "m", prompt: 10, cached: 2, completion: 3, reasoning: 1, finish: "stop", ms: 5 });
    expect(rpc).toHaveBeenCalledWith("record_assistant_usage", { p_call: "money", p_model: "m", p_prompt: 10, p_cached: 2, p_completion: 3 });
  });
});
