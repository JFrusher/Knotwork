// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

const notify = vi.fn();
let users: { created_at: string }[] = [];
let weddings = 0;
vi.mock("@/lib/env", () => ({ env: () => ({ CRON_SECRET: "sixteen-characters", NTFY_TOPIC: "a-long-secret-channel" }) }));
vi.mock("@/lib/server/ntfy", () => ({ notify: (alert: unknown) => notify(alert) }));
vi.mock("@/lib/documents/supabaseStore", () => ({
  adminDocumentsClient: () => ({
    auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } },
    from: () => ({ select: () => ({ gte: async () => ({ count: weddings, error: null }) }) }),
  }),
}));

import { GET } from "./route";

const run = (secret = "sixteen-characters") => GET(new Request("http://localhost/api/cron/digest", { headers: { authorization: `Bearer ${secret}` } }));
const hoursAgo = (hours: number) => ({ created_at: new Date(Date.now() - hours * 3_600_000).toISOString() });

beforeEach(() => {
  notify.mockReset();
  users = [];
  weddings = 0;
});

test("counts only the last day's accounts", async () => {
  users = [hoursAgo(1), hoursAgo(30)];
  weddings = 2;
  expect(await (await run()).json()).toEqual({ accounts: 1, weddings: 2 });
  expect(notify).toHaveBeenCalledWith({ title: "Since yesterday", message: "New accounts: 1. New weddings: 2." });
});

test("says nothing on a quiet day, and refuses a wrong secret", async () => {
  users = [hoursAgo(30)];
  expect((await run()).status).toBe(200);
  expect((await run("wrong")).status).toBe(401);
  expect(notify).not.toHaveBeenCalled();
});
