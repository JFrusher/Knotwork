import { afterEach, expect, test, vi } from "vitest";
import { POST } from "./route";

const look = (postcode: unknown, caller = "203.0.113.1") =>
  POST(new Request("http://localhost/api/postcode", { method: "POST", headers: { "x-forwarded-for": caller }, body: JSON.stringify({ postcode }) }));

const answers = (status: number, body: unknown) => {
  const fetched = vi.fn(async (_url: string, _init: RequestInit) => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetched);
  return fetched;
};

const knows = (result: unknown) => ({ status: 200, result: [{ query: "asked", result }] });

afterEach(() => vi.unstubAllGlobals());

test("a postcode comes back as a latitude and longitude, and only the postcode is sent on", async () => {
  const fetched = answers(200, knows({ latitude: 51.50101, longitude: -0.141563 }));
  const response = await look(" sw1a 1aa ");
  expect(await response.json()).toEqual({ latitude: 51.501, longitude: -0.1416 });
  const [url, sent] = fetched.mock.calls[0]!;
  // Not in the address: error reports keep the addresses this server fetches.
  expect(url).toBe("https://api.postcodes.io/postcodes");
  expect(JSON.parse(sent.body as string)).toEqual({ postcodes: ["sw1a 1aa"] });
});

test("a postcode nobody has is not found", async () => {
  answers(200, knows(null));
  const response = await look("ZZ1 1ZZ");
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "Postcode not found." });
});

test("a postcode with no position on the map says so", async () => {
  answers(200, knows({ latitude: null, longitude: null }));
  expect((await look("JE2 3AB")).status).toBe(404);
});

test.each([
  ["answers with an error", () => answers(500, {})],
  ["cannot be reached", () => vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("fetch failed"))))],
])("when the lookup service %s, it says the lookup failed", async (_name, down) => {
  down();
  const response = await look("SW1A 1AA");
  expect(response.status).toBe(502);
  expect((await response.json()).error).toMatch(/lookup is not working/);
});

test("what is not a postcode is never sent on", async () => {
  const fetched = answers(200, {});
  expect((await look("12 Acacia Avenue, London")).status).toBe(400);
  expect((await look(undefined)).status).toBe(400);
  expect(fetched).not.toHaveBeenCalled();
});

test("one address cannot look up without limit", async () => {
  answers(200, knows(null));
  for (let n = 0; n < 30; n++) await look("ZZ1 1ZZ", "203.0.113.9");
  expect((await look("ZZ1 1ZZ", "203.0.113.9")).status).toBe(429);
});
