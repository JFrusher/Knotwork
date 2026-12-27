import Anthropic from "@anthropic-ai/sdk";
import { ProviderError, type Ask, type Key, type Message, type Schema, type Usage } from "./provider";

/**
 * Anthropic, for someone who brought their own key. Its own API, not the
 * OpenAI-compatible one: the system prompt goes on its own, and JSON comes from
 * `output_config.format`. Thinking is left to the model's default; `effort` sets how much.
 */
type ClaudeKey = Extract<Key, { kind: "anthropic" }>;

function request(key: ClaudeKey, messages: Message[], ask: Ask) {
  return {
    model: key.model,
    max_tokens: ask.max,
    // The harness only ever puts system messages first.
    system: messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n"),
    messages: messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.image
          ? [
              { type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: m.image.slice(m.image.indexOf(",") + 1) } },
              { type: "text" as const, text: m.content },
            ]
          : m.content,
      })),
  };
}

/** Anthropic has no "none": its least is "low". */
const effortOf = (ask: Ask) => (ask.effort === "none" ? "low" : ask.effort);

function refused(error: unknown): never {
  if (error instanceof Anthropic.APIError && error.status !== undefined) {
    throw new ProviderError(error.status, error.status === 429 || error.status >= 500, error.message.slice(0, 300));
  }
  throw error;
}

function usage(key: ClaudeKey, raw: Anthropic.Usage | Anthropic.MessageDeltaUsage, input: number, stop: string | null, started: number): Usage {
  return {
    model: key.model,
    prompt: input,
    cached: raw.cache_read_input_tokens ?? 0,
    completion: raw.output_tokens,
    // Not told apart from the answer by this API.
    reasoning: 0,
    finish: stop === "end_turn" ? "stop" : stop === "max_tokens" ? "length" : (stop ?? ""),
    ms: Date.now() - started,
  };
}

const inputOf = (raw: Anthropic.Usage) => raw.input_tokens + (raw.cache_read_input_tokens ?? 0) + (raw.cache_creation_input_tokens ?? 0);

/** The reply a few words at a time. Throws `ProviderError` before the first word if Anthropic refuses. */
export async function claudeStream(key: ClaudeKey, messages: Message[], ask: Ask): Promise<ReadableStream<string>> {
  const started = Date.now();
  const client = new Anthropic({ apiKey: key.key });
  const events = await client.messages.create({ ...request(key, messages, ask), output_config: { effort: effortOf(ask) }, stream: true }).catch(refused);
  let input = 0;
  return new ReadableStream<string>({
    async start(out) {
      try {
        for await (const event of events) {
          if (event.type === "message_start") input = inputOf(event.message.usage);
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") out.enqueue(event.delta.text);
          if (event.type === "message_delta") ask.meter(usage(key, event.usage, input, event.delta.stop_reason, started));
        }
        out.close();
      } catch (error) {
        out.error(error);
      }
    },
  });
}

/** One whole reply as JSON in the shape of `schema`. */
export async function claudeComplete<T>(key: ClaudeKey, messages: Message[], ask: Ask, schema: Schema): Promise<T> {
  const started = Date.now();
  const client = new Anthropic({ apiKey: key.key });
  const reply = await client.messages
    .create({ ...request(key, messages, ask), output_config: { effort: effortOf(ask), format: { type: "json_schema", schema: schema.schema } } })
    .catch(refused);
  ask.meter(usage(key, reply.usage, inputOf(reply.usage), reply.stop_reason, started));
  const text = reply.content.find((block) => block.type === "text");
  if (reply.stop_reason === "refusal" || !text) throw new ProviderError(200, false, `no answer: ${reply.stop_reason}`);
  return JSON.parse(text.text) as T;
}
