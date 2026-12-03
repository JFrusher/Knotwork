import { expect, it, vi } from "vitest";
import { serverSentText } from "./provider";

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
