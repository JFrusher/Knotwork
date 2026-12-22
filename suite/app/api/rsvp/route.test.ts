// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { proofOf } from "@/lib/rsvp/schemas";
import { memoryStore } from "@/lib/rsvp/store";

/** The routes' wiring, with only the Supabase seams faked. The rules are the database's. */

const store = memoryStore();
const WEDDING = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a90";
let user: { id: string; email: string } | null = { id: "alice", email: "alice@example.com" };
let members = ["alice"];

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user, serverClient: async () => ({}) }));
vi.mock("@/lib/accounts/supabaseStore", () => ({
  accountsStore: () => ({ membersOf: async () => members.map((userId) => ({ userId })) }),
}));
vi.mock("@/lib/rsvp/supabaseStore", () => ({ rsvpStore: () => store }));

const route = await import("./route");
const answersRoute = await import("./answers/route");
const byToken = await import("./[token]/route");

const KEY = "a".repeat(43);
const put = (body: Record<string, unknown>) => route.PUT(new Request("http://localhost/api/rsvp", { method: "PUT", body: JSON.stringify(body) }));
const publishing = (linkId = "work", key = KEY, extra: Record<string, unknown> = {}) => ({
  weddingId: WEDDING, linkId, key, ciphertext: "c2VhbGVk", iv: "aXY=", fingerprint: "fp", closesAt: null, acceptsLate: false, ...extra,
});
const at = (token: string) => ({ params: Promise.resolve({ token }) });
const answer = async (token: string, responseKey: string, ciphertext = "eWVz") =>
  byToken.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ responseKey, ciphertext, iv: "aXY=", proof: await proofOf(KEY, token) }) }), at(token));

beforeEach(async () => {
  user = { id: "alice", email: "alice@example.com" };
  members = ["alice"];
  for (const link of await store.linksOf(WEDDING)) await store.takeDown(WEDDING, link.linkId);
  await store.clear(WEDDING, await store.answersOf(WEDDING));
});

test("a member publishes, and a guest reads the sealed form by token and nothing else", async () => {
  const { token } = (await (await put(publishing())).json()) as { token: string };
  const read = (await (await byToken.GET(new Request("http://localhost"), at(token))).json()) as Record<string, unknown>;
  expect(Object.keys(read).sort()).toEqual(["acceptsLate", "ciphertext", "closed", "closesAt", "iv", "publishedAt"]);
});

test("an answer without the link's proof is refused as if the link were gone", async () => {
  const { token } = (await (await put(publishing())).json()) as { token: string };
  const wrong = await byToken.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ responseKey: "g", ciphertext: "eWVz", iv: "aXY=", proof: await proofOf("other", token) }) }), at(token));
  expect(wrong.status).toBe(404);
});

test("a guest answers; the couple's members read it sealed, and mark it applied", async () => {
  const { token } = (await (await put(publishing())).json()) as { token: string };
  expect((await answer(token, "guest-1")).status).toBe(200);

  const listed = (await (await route.GET(new Request(`http://localhost/api/rsvp?wedding=${WEDDING}`))).json()) as {
    links: Array<{ key: string }>;
    answers: Array<{ responseKey: string; ciphertext: string; submittedAt: string; appliedAt: string | null }>;
  };
  expect(listed.links[0]!.key).toBe(KEY);
  expect(listed.answers).toMatchObject([{ responseKey: "guest-1", ciphertext: "eWVz", appliedAt: null }]);

  const { submittedAt } = listed.answers[0]!;
  await answersRoute.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ weddingId: WEDDING, answers: [{ responseKey: "guest-1", submittedAt }] }) }));
  expect((await store.answersOf(WEDDING))[0]!.appliedAt).not.toBeNull();
  const again = await answersRoute.PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ weddingId: WEDDING, answers: [{ responseKey: "guest-1", submittedAt }, { responseKey: "gone", submittedAt }] }) }));
  expect(await again.json()).toEqual({ applied: 1 });
});

test("a closed link refuses answers with a plain message; a taken-down one is not live", async () => {
  const { token } = (await (await put(publishing("old", KEY, { closesAt: "2020-01-01T00:00:00Z" }))).json()) as { token: string };
  const closed = await answer(token, "guest-1");
  expect(closed.status).toBe(403);
  expect(await closed.json()).toEqual({ error: "This RSVP has closed. Please ask the couple." });

  await route.DELETE(new Request("http://localhost", { method: "DELETE", body: JSON.stringify({ weddingId: WEDDING, linkId: "old" }) }));
  expect((await byToken.GET(new Request("http://localhost"), at(token))).status).toBe(404);
  expect((await answer(token, "guest-1")).status).toBe(404);
});

test("a guest's answer must be sealed and sized; the server refuses anything else", async () => {
  const { token } = (await (await put(publishing())).json()) as { token: string };
  const bad = (body: unknown) => byToken.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }), at(token));
  expect((await bad({ responseKey: "g", ciphertext: "not base64!", iv: "aXY=" })).status).toBe(400);
  expect((await bad({ responseKey: "g", ciphertext: "A".repeat(60_001), iv: "aXY=" })).status).toBe(400);
  expect((await bad({ responseKey: "g", ciphertext: "eWVz", iv: "aXY=", extra: 1 })).status).toBe(400);
  expect((await byToken.GET(new Request("http://localhost"), at("nope"))).status).toBe(404);
});

test("anyone not on the wedding is told it is not theirs", async () => {
  members = [];
  expect((await route.GET(new Request(`http://localhost/api/rsvp?wedding=${WEDDING}`))).status).toBe(404);
  expect((await put(publishing())).status).toBe(404);
  expect((await answersRoute.DELETE(new Request("http://localhost", { method: "DELETE", body: JSON.stringify({ weddingId: WEDDING, answers: [{ responseKey: "g", submittedAt: "2026-12-21T10:00:00.000Z" }] }) }))).status).toBe(404);
  user = null;
  expect((await put(publishing())).status).toBe(401);
});

test("opening a link's form is limited per device, before the token is even looked at; answers per device too", async () => {
  const { token } = (await (await put(publishing())).json()) as { token: string };
  const from = (ip: string, init: RequestInit = {}) => new Request("http://localhost", { ...init, headers: { "x-forwarded-for": ip } });
  for (let i = 0; i < 1200; i++) expect((await byToken.GET(from("203.0.113.7"), at(token))).status).toBe(200);
  expect((await byToken.GET(from("203.0.113.7"), at(token))).status).toBe(429);
  expect((await byToken.GET(from("203.0.113.8"), at(token))).status).toBe(200);

  const post = async () => byToken.POST(from("203.0.113.9", { method: "POST", body: JSON.stringify({ responseKey: "g", ciphertext: "eWVz", iv: "aXY=", proof: await proofOf(KEY, token) }) }), at(token));
  for (let i = 0; i < 60; i++) expect((await post()).status).toBe(200);
  expect((await post()).status).toBe(429);
});
