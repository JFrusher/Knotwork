// @vitest-environment node
import { expect, test, vi } from "vitest";

const stream = vi.fn();
vi.mock("@/lib/env", () => ({ charisAvailable: () => true, env: () => ({ GROQ_API_KEY: "test-key" }) }));
vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => null, serverClient: async () => ({}) }));
vi.mock("@/lib/suppliers/supabaseStore", () => ({ supplierStore: () => ({ read: async (token: string) => (token === "0123456789abcdef0123456789abcdef" ? { publishedAt: "2026-09-28T12:00:00Z" } : null) }) }));
vi.mock("@/lib/assistant/provider", async (original) => ({
  ...(await original<typeof import("@/lib/assistant/provider")>()),
  stream: (...args: unknown[]) => stream(...args),
}));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => null }));

const { POST } = await import("./route");

const ask = (content: string, who = "supplier", token = "0123456789abcdef0123456789abcdef", publishedAt = "2026-09-28T12:00:00Z") =>
  POST(new Request("http://localhost/api/assistant/sheet", { method: "POST", body: JSON.stringify({ who, token, publishedAt, facts: '{"arrive":"07:45"}', messages: [{ role: "user", content }] }) }));

test("a supplier with no account is answered by the small model, from their sheet", async () => {
  stream.mockResolvedValue(
    new ReadableStream<string>({
      start(controller) {
        controller.enqueue("At **07:45**.");
        controller.close();
      },
    }),
  );
  const response = await ask("What time do I arrive?");
  expect(await response.text()).toBe('{"text":"At **07:45**."}\n');
  const [, messages, options] = stream.mock.calls[0]!;
  expect(messages[0].content).toContain("call sheet");
  expect(messages[0].content).toContain('{"arrive":"07:45"}');
  expect(options.model).toBe("small");
});

test("a question holding a phone number is refused and nothing is sent", async () => {
  stream.mockClear();
  const response = await ask("Ring me on 07700 900123");
  expect(response.status).toBe(400);
  expect(stream).not.toHaveBeenCalled();
});

test("only a venue or a supplier asks here", async () => {
  expect((await ask("Hello", "couple")).status).toBe(400);
});

test("without a live link, or an account for a venue, nothing is sent", async () => {
  stream.mockClear();
  expect((await ask("Hello", "supplier", "f".repeat(32))).status).toBe(404);
  expect((await ask("Hello", "venue")).status).toBe(401);
  expect(stream).not.toHaveBeenCalled();
});

test("an old copy of a sheet that has since changed is not sent", async () => {
  stream.mockClear();
  expect((await ask("Hello", "supplier", undefined, "2026-09-01T00:00:00Z")).status).toBe(409);
  expect(stream).not.toHaveBeenCalled();
});
