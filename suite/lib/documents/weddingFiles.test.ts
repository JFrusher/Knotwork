import { expect, test, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { removeWeddingFiles } from "./weddingFiles";

test("removes every file under the wedding, however many pages", async () => {
  let held = Array.from({ length: 1500 }, (_, i) => `f${i}`);
  const bucket = {
    list: vi.fn(async (_path: string, options: { limit: number }) => ({ data: held.slice(0, options.limit).map((name) => ({ name })), error: null })),
    remove: vi.fn(async (paths: string[]) => {
      held = held.filter((name) => !paths.includes(`w1/${name}`));
      return { error: null };
    }),
  };
  await removeWeddingFiles({ storage: { from: () => bucket } } as unknown as SupabaseClient, "w1");
  expect(held).toEqual([]);
  expect(bucket.list).toHaveBeenCalledWith("w1", { limit: 1000 });
});

test("a failed removal is an error, not a silent skip", async () => {
  const bucket = { list: async () => ({ data: [{ name: "a" }], error: null }), remove: async () => ({ error: { message: "denied" } }) };
  await expect(removeWeddingFiles({ storage: { from: () => bucket } } as unknown as SupabaseClient, "w1")).rejects.toThrow("denied");
});
