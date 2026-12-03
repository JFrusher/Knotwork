// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { ProviderError } from "@/lib/assistant/provider";

let user: { id: string } | null = { id: "alice" };
let configured = true;
const stream = vi.fn();

vi.mock("@/lib/env", () => ({
  charisAvailable: () => configured,
  env: () => ({ GROQ_API_KEY: "test-key" }),
}));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => user }));
vi.mock("@/lib/assistant/provider", async (original) => ({
  ...(await original<typeof import("@/lib/assistant/provider")>()),
  stream: (...args: unknown[]) => stream(...args),
}));

const { POST } = await import("./route");

const ask = (body: unknown, ip = "203.0.113.1") =>
  POST(new Request("http://localhost/api/assistant", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip } }));
const question = (content: string) => ({ wedding: { guests: [{ code: "G1" }] }, page: "Seating", messages: [{ role: "user", content }] });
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
  stream.mockReset().mockImplementation(async () => words("G1 has ", "no table yet."));
});

test("relays the question with the wedding and page in the instructions, and streams the answer", async () => {
  const response = await ask(question("What is left?"));
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("G1 has no table yet.");

  const [key, messages] = stream.mock.calls[0] as [string, Array<{ role: string; content: string }>];
  expect(key).toBe("test-key");
  expect(messages[0]!.role).toBe("system");
  expect(messages[0]!.content).toContain('{"guests":[{"code":"G1"}]}');
  expect(messages[0]!.content).toContain("the Seating page");
  expect(messages[1]).toEqual({ role: "user", content: "What is left?" });
});

test("refuses contact details, in the question, the wedding or the page, without sending anything", async () => {
  expect((await ask(question("email them at a@b.com"))).status).toBe(400);
  expect((await ask({ ...question("hi"), wedding: { note: "07700 900123" } })).status).toBe(400);
  expect((await ask({ ...question("hi"), page: "alice@example.com" })).status).toBe(400);
  expect(stream).not.toHaveBeenCalled();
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
  expect(response.status).toBe(503);
});

test("a day's questions run out", async () => {
  for (let i = 0; i < 50; i++) expect((await ask(question("hi"))).status).toBe(200);
  expect((await ask(question("hi"))).status).toBe(429);
});
