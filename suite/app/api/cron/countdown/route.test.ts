// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let secret: string | undefined = "s3cret-s3cret-s3cret";
let configured = true;

vi.mock("@/lib/env", () => ({ env: () => ({ CRON_SECRET: secret }), countdownConfigured: () => configured, siteUrl: () => "https://k.example" }));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => ({}), documentStore: () => ({}) }));
vi.mock("@/lib/countdown/store", () => ({ subscribers: async () => [], weddingOf: async () => null, markSent: async () => undefined, stillOn: async () => true }));

const { GET } = await import("./route");
const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/countdown", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  secret = "s3cret-s3cret-s3cret";
  configured = true;
});

test("refused without the secret, and with no secret configured", async () => {
  expect((await call()).status).toBe(401);
  expect((await call("Bearer nope")).status).toBe(401);
  secret = undefined;
  expect((await call("Bearer undefined")).status).toBe(501);
});

test("a missing sender key is a loud 501, not a quiet run", async () => {
  configured = false;
  expect((await call("Bearer s3cret-s3cret-s3cret")).status).toBe(501);
});

test("with a sender and nobody opted in, it runs and sends nothing", async () => {
  const response = await call("Bearer s3cret-s3cret-s3cret");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ sent: 0 });
});
