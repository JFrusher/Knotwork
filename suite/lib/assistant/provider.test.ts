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
  const ask = { model: "small", effort: "low", max: 512, meter: () => {} } as const;
  const schema = { name: "route", schema: {} };

  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(unwritten()).mockResolvedValueOnce(written);
  await expect(complete({ kind: "groq", key: "k" }, [], ask, schema)).resolves.toEqual({ skill: "guests" });
  expect(fetch).toHaveBeenCalledTimes(2);

  fetch.mockReset().mockResolvedValueOnce(unwritten()).mockResolvedValueOnce(unwritten());
  await expect(complete({ kind: "groq", key: "k" }, [], ask, schema)).rejects.toThrow(ProviderError);
  expect(fetch).toHaveBeenCalledTimes(2);
  fetch.mockRestore();
});
