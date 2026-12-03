import { expect, it } from "vitest";
import { serverSentText } from "./provider";

it("reads the words out of server-sent events, across chunk boundaries", async () => {
  const chunks = [
    'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\ndata: {"choices":[{"delta":{"content":"G1 has"}}]}\n',
    '\ndata: {"choices":[{"delta":{"con',
    'tent":" no table."}}]}\n\ndata: [DONE]\n\n',
  ];
  const source = new ReadableStream<string>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk));
      controller.close();
    },
  });
  let text = "";
  for await (const part of source.pipeThrough(serverSentText())) text += part;
  expect(text).toBe("G1 has no table.");
});
