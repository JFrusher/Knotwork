// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let secret: string | undefined = "s3cret";
const checkIns: { status: string }[] = [];
let monitor: unknown;
let sweep: () => Promise<{ deleted: string[]; failures: unknown[] }>;

vi.mock("@sentry/nextjs", () => ({
  withScope: () => {},
  captureCheckIn: (checkIn: { status: string }, config?: unknown) => (checkIns.push(checkIn), (monitor ??= config), "id"),
  flush: async () => true,
}));
vi.mock("@/lib/env", () => ({ env: () => ({ CRON_SECRET: secret }) }));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => ({}), documentStore: () => ({}) }));
vi.mock("@/lib/documents/handlers", () => ({ sweepAbandonedDocuments: () => sweep() }));
vi.mock("@/lib/helpers/supabaseStore", () => ({ sweepHelperLinks: async () => 2 }));
vi.mock("@/lib/rsvp/supabaseStore", () => ({ sweepRsvp: async () => 3 }));
vi.mock("@/lib/site/supabaseStore", () => ({ sweepSiteLinks: async () => 1 }));

const { GET } = await import("./route");
const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/sweep", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  checkIns.length = 0;
  secret = "s3cret";
  sweep = async () => ({ deleted: ["a"], failures: [] });
});

test("nothing is swept without the secret, or with no secret configured", async () => {
  expect((await call()).status).toBe(401);
  expect((await call("Bearer nope")).status).toBe(401);
  expect((await call("Bearer s3cret-and-more")).status).toBe(401);
  secret = undefined;
  expect((await call("Bearer undefined")).status).toBe(501);
});

test("the right secret sweeps, and reports counts only", async () => {
  const response = await call("Bearer s3cret");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ deleted: 1, helperLinks: 2, rsvpLinks: 3, siteLinks: 1 });
  expect(checkIns.map((c) => c.status)).toEqual(["in_progress", "ok"]);
  expect(monitor).toMatchObject({ checkinMargin: 60 });
});

test("a wedding that would not delete makes the run fail loudly, after the helper and RSVP links are done", async () => {
  sweep = async () => ({ deleted: ["a"], failures: [new Error("no")] });
  const response = await call("Bearer s3cret");
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ deleted: 1, failed: 1, helperLinks: 2, rsvpLinks: 3, siteLinks: 1 });
  expect(checkIns.map((c) => c.status)).toEqual(["in_progress", "error"]);
});
