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

const ask = (body: unknown) =>
  POST(new Request("http://localhost/api/assistant", { method: "POST", body: JSON.stringify(body) }));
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

test("refuses contact details, in the question or the wedding, without sending anything", async () => {
  expect((await ask(question("email them at a@b.com"))).status).toBe(400);
  expect((await ask({ ...question("hi"), wedding: { note: "07700 900123" } })).status).toBe(400);
  expect(stream).not.toHaveBeenCalled();
});

test("is off without a key, and for anyone not signed in", async () => {
  configured = false;
  expect((await ask(question("hi"))).status).toBe(501);
  configured = true;
  user = null;
  expect((await ask(question("hi"))).status).toBe(401);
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
