// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let cookie: string | undefined;
let user: { id: string } | null = { id: "alice" };
const upserts: unknown[] = [];

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie ? { value: cookie } : undefined), delete: () => {} }) }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user }));
vi.mock("@/lib/documents/supabaseStore", () => ({
  adminDocumentsClient: () => ({ from: () => ({ upsert: async (row: unknown) => (upserts.push(row), { error: null }) }) }),
}));
vi.mock("@/lib/mail/mail", async (actual) => ({
  ...(await actual<typeof import("@/lib/mail/mail")>()),
  exchangeCode: async () => ({ email: "us@example.com", refreshToken: "refresh" }),
  seal: (plain: string) => `sealed:${plain}`,
}));

const { GET } = await import("./[provider]/route");
const callback = (query: string, provider = "google") =>
  GET(new Request(`http://localhost/api/mail/callback/${provider}?${query}`), { params: Promise.resolve({ provider }) });
const outcome = (response: Response) => new URL(response.headers.get("location")!).searchParams.get("mail");

beforeEach(() => {
  cookie = "state-1";
  user = { id: "alice" };
  upserts.length = 0;
});

test("the provider's answer with our own state keeps the account, sealed", async () => {
  expect(outcome(await callback("code=c&state=state-1"))).toBe("connected");
  expect(upserts).toEqual([{ user_id: "alice", provider: "google", email: "us@example.com", token: "sealed:refresh" }]);
});

test("a wrong or missing state, no code, no cookie, an unknown provider, or nobody signed in all fail, and keep nothing", async () => {
  expect(outcome(await callback("code=c&state=forged"))).toBe("failed");
  expect(outcome(await callback("code=c"))).toBe("failed");
  expect(outcome(await callback("state=state-1"))).toBe("failed");
  expect(outcome(await callback("code=c&state=state-1", "yahoo"))).toBe("failed");
  user = null;
  expect(outcome(await callback("code=c&state=state-1"))).toBe("failed");
  cookie = undefined;
  user = { id: "alice" };
  expect(outcome(await callback("code=c&state=state-1"))).toBe("failed");
  expect(upserts).toEqual([]);
});
