// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { memoryStore } from "@/lib/site/store";

/** The routes' wiring, with only the Supabase seams faked. The rules are the database's. */
const store = memoryStore();
const WEDDING = "0b7c2d36-5a3e-4f0e-9d1a-2c6b8e4f1a90";
let user: { id: string; email: string } | null;
let members: string[];

vi.mock("@/lib/env", () => ({ accountsConfigured: () => true }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user, serverClient: async () => ({}) }));
vi.mock("@/lib/accounts/supabaseStore", () => ({
  accountsStore: () => ({ membersOf: async () => members.map((userId) => ({ userId })) }),
}));
vi.mock("@/lib/site/supabaseStore", () => ({ siteStore: () => store }));

const route = await import("./route");
const byToken = await import("./[token]/route");
const photo = await import("./[token]/photo/route");

const publishing = (extra: Record<string, unknown> = {}) => ({
  weddingId: WEDDING, key: "a".repeat(43), ciphertext: "c2VhbGVk", iv: "aXY=", fingerprint: "fp", photo: null, token: null, ...extra,
});
const put = (body: unknown) => route.PUT(new Request("http://localhost/api/site", { method: "PUT", body: JSON.stringify(body) }));
const at = (token: string) => ({ params: Promise.resolve({ token }) });
const asGuest = (ip = "203.0.113.1") => new Request("http://localhost", { headers: { "x-forwarded-for": ip } });
const list = () => route.GET(new Request(`http://localhost/api/site?wedding=${WEDDING}`));
const down = () => route.DELETE(new Request("http://localhost/api/site", { method: "DELETE", body: JSON.stringify({ weddingId: WEDDING }) }));

beforeEach(async () => {
  user = { id: "alice", email: "alice@example.com" };
  members = ["alice"];
  await store.takeDown(WEDDING);
});

test("a member publishes; a guest reads the sealed page and photo by token, never the key", async () => {
  const { token } = (await (await put(publishing({ photo: { id: "p1", sealed: { ciphertext: "cGhvdG8=", iv: "aXY=" } } }))).json()) as { token: string };
  const read = await byToken.GET(asGuest(), at(token));
  expect(read.headers.get("cache-control")).toBe("no-store");
  expect(await read.json()).toEqual({ ciphertext: "c2VhbGVk", iv: "aXY=", hasPhoto: true });
  expect(await (await photo.GET(asGuest(), at(token))).json()).toEqual({ ciphertext: "cGhvdG8=", iv: "aXY=" });
  expect(await (await list()).json()).toMatchObject({ link: { token, key: "a".repeat(43), photoId: "p1" } });

  expect((await down()).status).toBe(200);
  expect((await byToken.GET(asGuest(), at(token))).status).toBe(404);
  expect((await photo.GET(asGuest(), at(token))).status).toBe(404);
});

test("anything not sealed, too big or of another shape is refused", async () => {
  expect((await put(publishing({ ciphertext: "<script>" }))).status).toBe(400);
  expect((await put(publishing({ extra: 1 }))).status).toBe(400);
  expect((await put(publishing({ photo: { id: "p1", sealed: { ciphertext: "A".repeat(700_001), iv: "aXY=" } } }))).status).toBe(400);
  expect((await byToken.GET(asGuest(), at("nope"))).status).toBe(404);
});

test("a refresh of a site since taken down is refused, not published", async () => {
  const { token } = (await (await put(publishing())).json()) as { token: string };
  expect((await put(publishing({ token }))).status).toBe(200);
  await down();
  expect((await put(publishing({ token }))).status).toBe(409);
  expect(await (await list()).json()).toEqual({ link: null });
});

test("anyone not on the wedding is told it is not theirs", async () => {
  members = [];
  expect((await list()).status).toBe(404);
  expect((await put(publishing())).status).toBe(404);
  expect((await down()).status).toBe(404);
  user = null;
  expect((await put(publishing())).status).toBe(401);
});

test("one address cannot try endless made-up tokens", async () => {
  let last = 0;
  for (let i = 0; i < 1201; i++) last = (await byToken.GET(asGuest("203.0.113.9"), at("nope"))).status;
  expect(last).toBe(429);
  expect((await photo.GET(asGuest("203.0.113.9"), at("nope"))).status).toBe(429);
});
