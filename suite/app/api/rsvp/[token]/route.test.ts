// @vitest-environment node
import { expect, test, vi } from "vitest";

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ serverClient: async () => ({}) }));
vi.mock("@/lib/rsvp/supabaseStore", () => ({ rsvpStore: () => ({ submit: async () => "gone" }) }));
const route = await import("./route");

test("one device cannot try endless made-up tokens", async () => {
  const post = (token: string) =>
    route.POST(new Request(`http://localhost/api/rsvp/${token}`, { method: "POST", headers: { "x-forwarded-for": "203.0.113.9" }, body: "{}" }), {
      params: Promise.resolve({ token }),
    });
  let last = 0;
  for (let i = 0; i < 301; i++) last = (await post(i.toString(16).padStart(32, "0"))).status;
  expect(last).toBe(429);
});
