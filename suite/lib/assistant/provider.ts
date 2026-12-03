/**
 * The one provider the assistant talks to.
 *
 * Groq, for a free tier that keeps no inference data by default (turn on Zero
 * Data Retention in its console as well). OpenAI-compatible, so a `fetch` is
 * the whole client. Two of its models: the big one answers, the small one only
 * picks which skill answers, on its own token allowance. Swapping provider is
 * an edit to this file; there is never a second one at runtime.
 */
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const MODELS = { big: "openai/gpt-oss-120b", small: "openai/gpt-oss-20b" } as const;

export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Ask {
  model: keyof typeof MODELS;
  effort: "low" | "medium";
}

/** A JSON schema in strict mode: every property required, no others. The provider keeps to it exactly. */
export interface Schema {
  name: string;
  schema: Record<string, unknown>;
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

async function call(apiKey: string, messages: Message[], ask: Ask, extra: Record<string, unknown>): Promise<Response> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MODELS[ask.model], messages, reasoning_effort: ask.effort, ...extra }),
  });
  if (!response.ok || !response.body) {
    throw new ProviderError(response.status, response.status === 429 || response.status >= 500);
  }
  return response;
}

/**
 * The reply, as text arriving a few words at a time.
 *
 * Throws `ProviderError` before the first word if the provider refuses.
 */
export async function stream(apiKey: string, messages: Message[], ask: Ask): Promise<ReadableStream<string>> {
  const response = await call(apiKey, messages, ask, { stream: true });
  return response.body!.pipeThrough(new TextDecoderStream()).pipeThrough(serverSentText());
}

/** One whole reply as JSON in the shape of `schema`, which strict mode guarantees. */
export async function complete<T>(apiKey: string, messages: Message[], ask: Ask, schema: Schema): Promise<T> {
  const response = await call(apiKey, messages, ask, {
    response_format: { type: "json_schema", json_schema: { ...schema, strict: true } },
  });
  const body = (await response.json()) as { choices: Array<{ message: { content: string } }> };
  return JSON.parse(body.choices[0]!.message.content) as T;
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
