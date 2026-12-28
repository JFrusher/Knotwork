// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { ProviderError } from "@/lib/assistant/provider";

let user: { id: string } | null = { id: "alice" };
let configured = true;
const stream = vi.fn();
const complete = vi.fn();
let admin: object | null = null;
const after = vi.fn();
const recordUsage = vi.fn();

vi.mock("@/lib/env", () => ({
  charisAvailable: () => configured,
  env: () => ({ GROQ_API_KEY: "test-key" }),
}));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user }));
vi.mock("@/lib/assistant/provider", async (original) => ({
  ...(await original<typeof import("@/lib/assistant/provider")>()),
  stream: (...args: unknown[]) => stream(...args),
  complete: (...args: unknown[]) => complete(...args),
}));

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (task: unknown) => after(task) }));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => admin }));
vi.mock("@/lib/assistant/usage", () => ({ recordUsage: (...args: unknown[]) => recordUsage(...args), roomToday: async () => true }));

const { POST } = await import("./route");

const ask = (body: unknown, ip = "203.0.113.1") =>
  POST(new Request("http://localhost/api/assistant", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip } }));
const WEDDING = {
  date: "2027-06-12",
  venue: "",
  couple: [],
  site: { look: "classic", sections: [], day: [], mayChange: true },
  style: { now: null, mayChange: true },
  now: { date: "2027-01-10", time: "10:00" },
  counts: { waiting: 0, yes: 1, dietary: {} },
  guests: { columns: ["code"], rows: [["G1"]] },
  tables: [],
  money: { budget: null, committed: 0, left: null, drinksEstimate: null, suppliers: [] },
  helpers: [],
  boxes: [],
  ceremony: [],
  photos: [],
  laid: null,
  actions: [],
  day: [],
  plan: { zones: [] },
  checklist: { overdue: [], comingUp: [], later: [], undated: [], done: 0 },
};
const question = (content: string) => ({ wedding: WEDDING, page: "Seating", messages: [{ role: "user", content }] });
const words = (...parts: string[]) =>
  new ReadableStream<string>({
    start(controller) {
      parts.forEach((part) => controller.enqueue(part));
      controller.close();
    },
  });

beforeEach(() => {
  user = { id: `user-${Math.random()}` };
  configured = true;
  admin = null;
  after.mockReset();
  stream.mockReset().mockImplementation(async () => words("G1 has ", "no table yet."));
  complete.mockReset().mockResolvedValue({ skill: "seating" });
});

test("runs the harness with the wedding and page, and streams what happens as it happens", async () => {
  const response = await ask(question("What is left?"));
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("ndjson");
  const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
  expect(events).toContainEqual({ skill: "seating" });
  expect(events.filter((e) => e.text).map((e) => e.text).join("")).toBe("G1 has no table yet.");

  const [key, messages] = stream.mock.calls[0] as [string, Array<{ role: string; content: string }>];
  expect(key).toEqual({ kind: "groq", key: "test-key" });
  expect(messages[0]!.role).toBe("system");
  expect(messages[0]!.content).toContain('"rows":[["G1"]]');
  // The page and the time go with the question, so the system prompt is the same on every page, every minute.
  expect(messages[0]!.content).not.toContain("Seating page");
  expect(messages[1]).toEqual({ role: "user", content: `[Seating page · ${WEDDING.now.date} ${WEDDING.now.time}]\nWhat is left?` });
});

test("tells a page that is out of date to reload when its wedding is not the shape this version reads", async () => {
  const { ceremony: _ceremony, ...old } = WEDDING;
  const response = await ask({ ...question("hi"), wedding: old });
  expect(response.status).toBe(400);
  expect((await response.json()).error).toBe("Knotwork has been updated since this page loaded. Reload it, and Charis will answer.");
});

test("refuses a wedding too big to send, before spending any allowance", async () => {
  const response = await ask({ ...question("hi"), wedding: { ...WEDDING, note: "x".repeat(200_001) } });
  expect(response.status).toBe(413);
  expect(stream).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
});

test("skips choosing when the couple picked a skill, and refuses one that does not exist", async () => {
  expect((await ask({ ...question("hi"), skill: "money" })).status).toBe(200);
  expect(complete).not.toHaveBeenCalled();
  expect((await ask({ ...question("hi"), skill: "hack" })).status).toBe(400);
});

test("refuses contact details, in the question, the wedding or the page, without sending anything", async () => {
  expect((await ask(question("email them at a@b.com"))).status).toBe(400);
  expect((await ask({ ...question("hi"), wedding: { ...WEDDING, note: "07700 900123" } })).status).toBe(400);
  expect((await ask({ ...question("hi"), page: "alice@example.com" })).status).toBe(400);
  expect(stream).not.toHaveBeenCalled();
});

test("a refused question costs no allowance", async () => {
  for (let i = 0; i < 50; i++) expect((await ask(question("email a@b.com"), "198.51.100.9")).status).toBe(400);
  expect((await ask(question("hi"), "198.51.100.9")).status).toBe(200);
});

test("is off without a key", async () => {
  configured = false;
  expect((await ask(question("hi"))).status).toBe(501);
});

test("a visitor who is not signed in gets a few questions, counted by where they ask from", async () => {
  user = null;
  for (let i = 0; i < 8; i++) expect((await ask(question("hi"), "198.51.100.7")).status).toBe(200);
  const spent = await ask(question("hi"), "198.51.100.7");
  expect(spent.status).toBe(429);
  expect(((await spent.json()) as { error: string }).error).toContain("Sign in");
  expect((await ask(question("hi"), "198.51.100.8")).status).toBe(200);
});

test("says it is resting when the provider's quota is used up", async () => {
  stream.mockRejectedValue(new ProviderError(429, true));
  const response = await ask(question("hi"));
  expect(await response.text()).toContain('{"error":"Charis is resting. Try again in a few minutes."}');
});

test("a day's questions run out", async () => {
  for (let i = 0; i < 50; i++) expect((await ask(question("hi"))).status).toBe(200);
  expect((await ask(question("hi"))).status).toBe(429);
});

test("an own key is used instead of the shared one, with no day's cap, even where the shared one is not set up", async () => {
  configured = false;
  const ownKey = { kind: "openai", key: "sk-own", base: "https://203.0.113.5/v1/", model: "their-model" };
  for (let i = 0; i < 30; i++) expect((await ask({ ...question("hi"), ownKey })).status).toBe(200);
  expect(stream.mock.calls[0]![0]).toEqual({ ...ownKey, base: "https://203.0.113.5/v1" });
  // Past a minute's worth it waits: the server is not a free relay.
  expect((await ask({ ...question("hi"), ownKey })).status).toBe(429);
});

test("an own key is refused when signed out, and nothing is sent", async () => {
  user = null;
  const response = await ask({ ...question("hi"), ownKey: { kind: "groq", key: "gsk-own" } });
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ signIn: true });
  expect(stream).not.toHaveBeenCalled();
});

test("an own key pointed inside the network is refused, and nothing is sent", async () => {
  for (const base of ["https://127.0.0.1/v1", "https://169.254.169.254/latest", "https://[::1]/v1", "https://[::ffff:127.0.0.1]/v1", "http://203.0.113.5/v1"]) {
    expect((await ask({ ...question("hi"), ownKey: { kind: "openai", key: "k", base, model: "m" } })).status).toBe(400);
  }
  expect(stream).not.toHaveBeenCalled();
});

test("the day's count is still being written when the server is allowed to stop", async () => {
  admin = {};
  let written!: () => void;
  recordUsage.mockReturnValue(new Promise<void>((resolve) => (written = resolve)));
  stream.mockImplementation(async (_key: unknown, _messages: unknown, asked: { meter: (usage: object) => void }) => {
    asked.meter({ model: "m", prompt: 1, cached: 0, completion: 1 });
    return words("Done.");
  });
  await (await ask(question("What is left?"))).text();

  // A serverless function is frozen once its response ends, unless `after` still holds work.
  let released = false;
  const held = (after.mock.calls[0]![0] as () => Promise<unknown>)().then(() => (released = true));
  await new Promise((resolve) => setTimeout(resolve));
  expect(released).toBe(false);
  written();
  await held;
});
