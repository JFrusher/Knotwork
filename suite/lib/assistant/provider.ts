/**
 * The one model the assistant talks to.
 *
 * Groq, for a free tier that keeps no inference data by default (turn on Zero
 * Data Retention in its console as well). OpenAI-compatible, so a `fetch` is
 * the whole client. Swapping provider is an edit to this file; there is never a
 * second one at runtime.
 */
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

/** The provider said no. `resting` is its quota or an outage: try later, nothing is wrong with the request. */
export class ProviderError extends Error {
  constructor(
    readonly status: number,
    readonly resting: boolean,
  ) {
    super(`Assistant provider answered ${status}`);
  }
}

/**
 * The reply, as text arriving a few words at a time.
 *
 * Throws `ProviderError` before the first word if the provider refuses, so the
 * route can still answer with a status; once words flow, the request has worked.
 */
export async function stream(apiKey: string, messages: Message[]): Promise<ReadableStream<string>> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, messages, stream: true }),
  });
  if (!response.ok || !response.body) {
    throw new ProviderError(response.status, response.status === 429 || response.status >= 500);
  }
  return response.body.pipeThrough(new TextDecoderStream()).pipeThrough(serverSentText());
}

/** Server-sent events in, the text of each `delta` out. */
export function serverSentText(): TransformStream<string, string> {
  let buffer = "";
  return new TransformStream({
    transform(chunk, out) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        const text = (JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> }).choices?.[0]?.delta?.content;
        if (text) out.enqueue(text);
      }
    },
  });
}
