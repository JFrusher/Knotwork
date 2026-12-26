// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { ProviderError } from "@/lib/assistant/provider";

let user: { id: string } | null = { id: "alice" };
const complete = vi.fn();
const logError = vi.fn();
vi.mock("@/lib/server/log", () => ({ requestLog: () => ({ info: vi.fn(), error: logError }) }));

vi.mock("@/lib/env", () => ({ charisAvailable: () => true, env: () => ({ GROQ_API_KEY: "test-key" }) }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user }));
vi.mock("@/lib/assistant/provider", async (original) => ({
  ...(await original<typeof import("@/lib/assistant/provider")>()),
  complete: (...args: unknown[]) => complete(...args),
}));
// The shared count in Postgres, when a test has one: it is waited for.
let counted: object | null = null;
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => counted }));
const roomToday = vi.fn(async () => true);
vi.mock("@/lib/assistant/usage", () => ({ roomToday: () => roomToday(), recordUsage: vi.fn() }));

const { POST } = await import("./route");

const send = (text: string) => POST(new Request("http://localhost/api/quotes/read", { method: "POST", body: JSON.stringify({ text }) }));
const READ = { supplier: "Fern", what: "Flowers", lines: [], servicePercent: null, vat: "", vatPercent: null, deposit: null, depositIsPercent: true, goodUntil: "", balanceDueOn: "", check: [] };

beforeEach(() => {
  user = { id: `user-${Math.random()}` };
  counted = null;
  complete.mockReset().mockResolvedValue(READ);
});

test("sends the quote's words to the model and returns what it read", async () => {
  const response = await send("Bouquet £120");
  expect(await response.json()).toEqual(READ);
  expect(complete.mock.calls[0]![1].at(-1)).toEqual({ role: "user", content: "Bouquet £120" });
});

test.each(["ring 07700 900123", "mail sam@petal.example"])("sends nothing when the text still holds a contact detail: %s", async (text) => {
  const response = await send(text);
  expect(response.status).toBe(400);
  expect(complete).not.toHaveBeenCalled();
});

test("refuses text too long for the provider", async () => {
  expect((await send("a ".repeat(6_001))).status).toBe(400);
  expect(complete).not.toHaveBeenCalled();
});

test("says the service is busy when the provider is resting", async () => {
  complete.mockRejectedValue(new ProviderError(429, true));
  expect((await send("Bouquet £120")).status).toBe(503);
});

test("refuses an answer that is not in the shape asked for", async () => {
  complete.mockResolvedValue({ supplier: "Fern" });
  expect((await send("Bouquet £120")).status).toBe(500);
});

const picture = (ownKey?: object) =>
  POST(new Request("http://localhost/api/quotes/read", { method: "POST", body: JSON.stringify({ image: "data:image/jpeg;base64,AAAA", ownKey }) }));

test("reads a picture with the photo model, inside its limit for one answer", async () => {
  expect((await picture()).status).toBe(200);
  const [, messages, ask] = complete.mock.calls[0]!;
  expect(messages.at(-1).image).toBe("data:image/jpeg;base64,AAAA");
  expect(ask).toMatchObject({ model: "photo", max: 1000 });
});

test("stops at five pictures a day on the shared key", async () => {
  for (let page = 0; page < 5; page += 1) expect((await picture()).status).toBe(200);
  expect((await picture()).status).toBe(429);
  expect(complete).toHaveBeenCalledTimes(5);
});

test("says so when someone's own model will not read a picture", async () => {
  complete.mockRejectedValue(new ProviderError(400, false));
  const response = await picture({ kind: "groq", key: "theirs" });
  expect((await response.json()).error).toMatch(/may not read pictures/);
});

test("takes nothing but a JPEG as a picture", async () => {
  const response = await POST(new Request("http://localhost/api/quotes/read", { method: "POST", body: JSON.stringify({ image: "https://example.com/a.jpg" }) }));
  expect(response.status).toBe(400);
  expect(complete).not.toHaveBeenCalled();
});

test("a refused picture does not cost one of the day's questions", async () => {
  for (let page = 0; page < 12; page += 1) await picture();
  // A visitor or account has more questions than pictures: they are all still there but the five.
  for (let asked = 5; asked < 50; asked += 1) expect((await send("Bouquet £120")).status).toBe(200);
});

test("a picture refused for want of questions is not counted as one of the five", async () => {
  for (let asked = 0; asked < 50; asked += 1) await send("Bouquet £120");
  for (let page = 0; page < 6; page += 1) expect((await (await picture()).json()).error).toMatch(/questions used up/);
});

test("keeps the provider's words, which may quote the page, out of the log", async () => {
  complete.mockRejectedValue(new ProviderError(400, false, "could not read 'Bouquet for Niamh'", "bad_request"));
  await picture();
  expect(String(logError.mock.lastCall![0].err)).toBe("Error: Assistant provider answered 400 bad_request");
});

test("two pictures at once for the last of the five cost one question between them", async () => {
  counted = {};
  for (let page = 0; page < 4; page += 1) await picture();
  const both = await Promise.all([picture(), picture()]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 429]);
  for (let asked = 5; asked < 50; asked += 1) expect((await send("Bouquet £120")).status).toBe(200);
});

test("someone out of questions is refused without reading the shared count", async () => {
  counted = {};
  for (let asked = 0; asked < 50; asked += 1) await send("Bouquet £120");
  roomToday.mockClear();
  expect((await send("Bouquet £120")).status).toBe(429);
  expect(roomToday).not.toHaveBeenCalled();
});

test("says so when a page holds more than one answer can", async () => {
  complete.mockImplementation(async (_key, _messages, ask) => {
    ask.meter({ model: "m", prompt: 1, cached: 0, completion: 1000, reasoning: 0, finish: "length", ms: 1 });
    throw new SyntaxError("Unterminated string: Bouquet for Niamh");
  });
  expect((await picture()).status).toBe(413);
});
