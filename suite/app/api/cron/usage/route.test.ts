// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let secret: string | undefined = "s3cret";
let rpc: () => Promise<{ data: number | null; error: unknown }>;
const checkIns: { status: string }[] = [];
let monitor: unknown;

vi.mock("@sentry/nextjs", () => ({
  withScope: () => {},
  captureCheckIn: (checkIn: { status: string }, config?: unknown) => (checkIns.push(checkIn), (monitor ??= config), "id"),
  flush: async () => true,
}));
vi.mock("@/lib/env", () => ({ env: () => ({ CRON_SECRET: secret }) }));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => ({ rpc: () => rpc() }) }));

const { GET } = await import("./route");
const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/usage", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  checkIns.length = 0;
  secret = "s3cret";
  rpc = async () => ({ data: 3, error: null });
});

test("no snapshot without the secret, or with none configured", async () => {
  expect((await call()).status).toBe(401);
  expect((await call("Bearer nope")).status).toBe(401);
  secret = undefined;
  expect((await call("Bearer undefined")).status).toBe(501);
});

test("the right secret writes the snapshot and reports a count only", async () => {
  const response = await call("Bearer s3cret");
  expect(await response.json()).toEqual({ weddings: 3 });
  expect(checkIns.map((c) => c.status)).toEqual(["in_progress", "ok"]);
  expect(monitor).toMatchObject({ checkinMargin: 60 });
});

test("a failed snapshot is a 503 and an error check-in", async () => {
  rpc = async () => ({ data: null, error: new Error("boom") });
  expect((await call("Bearer s3cret")).status).toBe(503);
  expect(checkIns.map((c) => c.status)).toEqual(["in_progress", "error"]);
});
