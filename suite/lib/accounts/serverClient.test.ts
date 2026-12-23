// @vitest-environment node
import { expect, test, vi } from "vitest";
import { serverClient } from "./serverClient";

const set = vi.fn(() => {
  throw new Error("Cookies can only be modified in a Server Action or Route Handler.");
});
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set }) }));
vi.mock("@/lib/env", () => ({ accountsConfigured: () => true, env: () => ({ SUPABASE_URL: "http://x", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: (_url: string, _key: string, options: object) => options }));

type Options = { cookies: { setAll: (toSet: Array<{ name: string; value: string; options: object }>) => void } };
const dead = [{ name: "sb-auth-token", value: "", options: {} }];

test("a page's client does not try to write the cookies Next would refuse", async () => {
  const client = (await serverClient({ inPage: true })) as unknown as Options;
  expect(() => client.cookies.setAll(dead)).not.toThrow();
  expect(set).not.toHaveBeenCalled();
});

test("a route's client writes them", async () => {
  const client = (await serverClient()) as unknown as Options;
  expect(() => client.cookies.setAll(dead)).toThrow();
});
