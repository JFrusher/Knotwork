// @vitest-environment node
import * as Sentry from "@sentry/nextjs";
import { expect, test } from "vitest";
import { scrubEvent } from "@/lib/sentry/scrub";
import { requestLog } from "./log";

test("every line a request logs carries that request's id", () => {
  const request = new Request("http://localhost/api/x", { headers: { "x-request-id": "req-42" } });
  expect(requestLog(request).bindings()).toEqual({ requestId: "req-42" });
});

test("an error a route caught and logged reaches Sentry, with its label, code, request id and words, less the personal ones", async () => {
  const sent: Sentry.ErrorEvent[] = [];
  Sentry.init({
    dsn: "https://key@sentry.example/1",
    beforeSend: (event) => {
      sent.push(scrubEvent(event));
      return null;
    },
  });
  const request = new Request("http://localhost/api/x", { headers: { "x-request-id": "req-42" } });
  // Built up, so that it is not in the lines of source a report carries.
  const guest = ["Row", "an"].join("");
  requestLog(request).warn({ err: new Error("only a warning") }, "[x] warned");
  requestLog(request).error({ err: Object.assign(new Error(`${guest} is not found`), { code: "23505" }) }, "[x] GET /api/x");
  requestLog(request).error({ err: { code: "42501", details: `Key (name)=(${guest}) already exists.` } }, "[x] POST /api/x");
  await Sentry.flush(1000);
  expect(sent.map((event) => event.tags)).toEqual(expect.arrayContaining([
    expect.objectContaining({ where: "[x] GET /api/x", code: "23505", request_id: "req-42" }),
    expect.objectContaining({ where: "[x] POST /api/x", code: "42501" }),
  ]));
  expect(sent).toHaveLength(2);
  expect(JSON.stringify(sent)).not.toContain(guest);
  expect(sent.map((event) => event.exception?.values?.[0]?.value)).toContain("… is not found");
});
