import { expect, it, vi } from "vitest";
import { complete, ProviderError, serverSentText } from "./provider";

it("reads the words out of server-sent events, across chunk boundaries", async () => {
  const chunks = [
    'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\ndata: {"choices":[{"delta":{"content":"G1 has"}}]}\n',
    '\ndata: {"choices":[{"delta":{"con',
    'tent":" no table."},"finish_reason":"stop"}]}\n\n',
    'data: {"choices":[],"usage":{"prompt_tokens":900,"completion_tokens":40,"prompt_tokens_details":{"cached_tokens":800}}}\n\ndata: [DONE]\n\n',
  ];
  const source = new ReadableStream<string>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });
  const done = vi.fn();
  let text = "";
  for await (const part of source.pipeThrough(serverSentText(done))) text += part;
  expect(text).toBe("G1 has no table.");
  // The usage comes last, after the words, with why it stopped.
  expect(done).toHaveBeenCalledWith(expect.objectContaining({ prompt_tokens: 900, prompt_tokens_details: { cached_tokens: 800 } }), "stop");
});

it("asks once more when the model writes no JSON at all, and only once", async () => {
  const unwritten = () => Response.json({ error: { message: "Failed to validate JSON.", code: "json_validate_failed" } }, { status: 400 });
  const written = Response.json({ choices: [{ message: { content: '{"skill":"guests"}' }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  const ask = { model: "small", effort: "low", max: 512, meter: () => {}, pause: () => {} } as const;
  const schema = { name: "route", schema: {} };

  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(unwritten()).mockResolvedValueOnce(written);
  await expect(complete({ kind: "groq", key: "k" }, [], ask, schema)).resolves.toEqual({ skill: "guests" });
  expect(fetch).toHaveBeenCalledTimes(2);

  fetch.mockReset().mockResolvedValueOnce(unwritten()).mockResolvedValueOnce(unwritten());
  await expect(complete({ kind: "groq", key: "k" }, [], ask, schema)).rejects.toThrow(ProviderError);
  expect(fetch).toHaveBeenCalledTimes(2);
  fetch.mockRestore();
});

it("waits out the provider's short pause once, and gives up on a long one", async () => {
  vi.useFakeTimers();
  const busy = (seconds: number) => Response.json({ error: { message: "Rate limit reached" } }, { status: 429, headers: { "retry-after": String(seconds) } });
  const written = () => Response.json({ choices: [{ message: { content: '{"skill":"guests"}' }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
  const pause = vi.fn();
  const ask = { model: "small", effort: "low", max: 512, meter: () => {}, pause } as const;
  const schema = { name: "route", schema: {} };

  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(busy(8)).mockResolvedValueOnce(written());
  const answered = complete({ kind: "groq", key: "k" }, [], ask, schema);
  await vi.advanceTimersByTimeAsync(8000);
  await expect(answered).resolves.toEqual({ skill: "guests" });
  expect(pause).toHaveBeenCalledWith(8);

  fetch.mockReset().mockResolvedValueOnce(busy(3600));
  await expect(complete({ kind: "groq", key: "k" }, [], ask, schema)).rejects.toMatchObject({ status: 429, resting: true });
  expect(fetch).toHaveBeenCalledTimes(1);

  fetch.mockReset().mockResolvedValueOnce(busy(2)).mockResolvedValueOnce(busy(2));
  const twice = expect(complete({ kind: "groq", key: "k" }, [], ask, schema)).rejects.toMatchObject({ resting: true });
  await vi.advanceTimersByTimeAsync(2000);
  await twice;
  expect(fetch).toHaveBeenCalledTimes(2);
  fetch.mockRestore();
  vi.useRealTimers();
});

it("does not follow a redirect from the address someone brought", async () => {
  const ask = { model: "small", effort: "low", max: 512, meter: () => {}, pause: () => {} } as const;
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
  await expect(complete({ kind: "openai", key: "k", base: "https://ai.example.com/v1", model: "m" }, [], ask, { name: "route", schema: {} })).rejects.toThrow();
  expect(fetch).toHaveBeenCalledWith("https://ai.example.com/v1/chat/completions", expect.objectContaining({ redirect: "error" }));
  fetch.mockRestore();
});
