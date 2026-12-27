// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

const notify = vi.fn();
let topic: string | undefined = "a-long-secret-channel";
vi.mock("@/lib/env", () => ({ env: () => ({ NTFY_TOPIC: topic }) }));
vi.mock("@/lib/server/ntfy", () => ({ notify: (alert: unknown) => notify(alert) }));

import { POST } from "./route";

const call = (key: string) => POST(new Request(`http://localhost/api/alerts/crash?key=${key}`, { method: "POST", body: '{"user":"ada@example.com"}' }));

beforeEach(() => {
  notify.mockReset();
  topic = "a-long-secret-channel";
});

test("sends fixed words and nothing from the report", async () => {
  expect((await call("a-long-secret-channel")).status).toBe(204);
  expect(JSON.stringify(notify.mock.calls)).not.toContain("ada@example.com");
  expect(notify).toHaveBeenCalledTimes(1);
});

test("refuses a wrong key, and everything with no channel set", async () => {
  expect((await call("wrong")).status).toBe(401);
  topic = undefined;
  expect((await call("")).status).toBe(501);
  expect(notify).not.toHaveBeenCalled();
});
