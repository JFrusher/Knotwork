import { claudeComplete, claudeStream } from "./claude";

/**
 * The provider the assistant talks to.
 *
 * Groq by default, for a free tier that keeps no inference data by default (turn
 * on Zero Data Retention in its console as well). OpenAI-compatible, so a `fetch`
 * is the whole client. Two of its models: the big one answers, the small one only
 * picks which skill answers, on its own token allowance.
 *
 * Someone may bring their own key instead, sent with each question and kept
 * nowhere here: Groq, any OpenAI-compatible service, or Anthropic. Their one
 * model then does both jobs.
 */
const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
/** `photo` reads pictures, which the other two cannot. */
export const MODELS = { big: "openai/gpt-oss-120b", small: "openai/gpt-oss-20b", photo: "qwen/qwen3.8-27b" } as const;

/** Whose key a call goes out on, and where. `base` is checked to be a public https address before it gets here. */
export type Key =
  | { kind: "groq"; key: string }
  | { kind: "openai"; key: string; base: string; model: string }
  | { kind: "anthropic"; key: string; model: string };

/** The model a call runs on: their one model, or Groq's big or small. */
export const modelFor = (key: Key, ask: Ask): string => (key.kind === "groq" ? MODELS[ask.model] : key.model);

export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
  /** A JPEG as a data URL, read along with `content`. */
  image?: string;
}

export interface Ask {
  model: keyof typeof MODELS;
  /** "none" is for the photo model, which does not think in these steps. */
  effort: "none" | "low" | "medium";
  /** The most it may write, thinking included: a ceiling on a runaway answer. */
  max: number;
  /** Told what the call cost, once it is done. */
  meter: Meter;
  /** Told when the provider asks for a short pause before it answers, in seconds. */
  pause: (seconds: number) => void;
}

/** What one call cost, as the provider counted it. */
export interface Usage {
  model: string;
  prompt: number;
  /** Of `prompt`, read from the provider's cache: not counted against the limits. */
  cached: number;
  completion: number;
  /** Of `completion`, spent thinking. */
  reasoning: number;
  /** Why it stopped: "stop", or "length" when `max` cut it short. */
  finish: string;
  ms: number;
}
export type Meter = (usage: Usage) => void;

interface RawUsage {
  prompt_tokens: number;
  completion_tokens: number;
  prompt_tokens_details?: { cached_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
}

function usage(model: string, raw: RawUsage, finish: string, started: number): Usage {
  return {
    model,
    prompt: raw.prompt_tokens,
    cached: raw.prompt_tokens_details?.cached_tokens ?? 0,
    completion: raw.completion_tokens,
    reasoning: raw.completion_tokens_details?.reasoning_tokens ?? 0,
    finish,
    ms: Date.now() - started,
  };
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
    /** What the provider said was wrong, for the logs. */
    said = "",
    /** The provider's own name for what went wrong, such as `json_validate_failed`. */
    readonly code = "",
  ) {
    super(`Assistant provider answered ${status}${said ? `: ${said}` : ""}`);
  }
}

/** The longest pause asked for that is waited out; a longer one is a day's limit, not a minute's. */
const WAIT_MAX_S = 30;

async function call(key: Exclude<Key, { kind: "anthropic" }>, messages: Message[], ask: Ask, extra: Record<string, unknown>, waited = false): Promise<Response> {
  const response = await fetch(key.kind === "groq" ? ENDPOINT : `${key.base}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${key.key}`, "content-type": "application/json" },
    // `ownKey` vetted only the first address: a redirect would reach one it never saw.
    redirect: "error",
    body: JSON.stringify({
      model: modelFor(key, ask),
      messages: messages.map(({ image, ...message }) =>
        image ? { role: message.role, content: [{ type: "text", text: message.content }, { type: "image_url", image_url: { url: image } }] } : message,
      ),
      // Groq's own setting; another service may refuse a field it does not know.
      ...(key.kind === "groq" ? { reasoning_effort: ask.effort } : {}),
      max_completion_tokens: ask.max,
      ...extra,
    }),
  });
  // The minute's token allowance is spent: the provider says how many seconds until it is back.
  const seconds = Number(response.headers.get("retry-after"));
  if (response.status === 429 && !waited && seconds > 0 && seconds <= WAIT_MAX_S) {
    ask.pause(seconds);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    return call(key, messages, ask, extra, true);
  }
  if (!response.ok || !response.body) {
    const error = ((await response.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null)?.error;
    throw new ProviderError(response.status, response.status === 429 || response.status >= 500, (error?.message ?? "").slice(0, 300), error?.code ?? "");
  }
  return response;
}

/**
 * The reply, as text arriving a few words at a time.
 *
 * Throws `ProviderError` before the first word if the provider refuses.
 */
export async function stream(key: Key, messages: Message[], ask: Ask): Promise<ReadableStream<string>> {
  if (key.kind === "anthropic") return claudeStream(key, messages, ask);
  const started = Date.now();
  const response = await call(key, messages, ask, { stream: true, stream_options: { include_usage: true } });
  return response.body!
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(serverSentText((raw, finish) => ask.meter(usage(modelFor(key, ask), raw, finish, started))));
}

/** The provider's codes for a reply that never became the JSON asked for. */
const UNWRITTEN = new Set(["output_parse_failed", "json_validate_failed"]);

/** One whole reply as JSON in the shape of `schema`, which strict mode guarantees. */
export async function complete<T>(key: Key, messages: Message[], ask: Ask, schema: Schema): Promise<T> {
  if (key.kind === "anthropic") return claudeComplete<T>(key, messages, ask, schema);
  const started = Date.now();
  const extra = { response_format: { type: "json_schema", json_schema: { ...schema, strict: true } } };
  // Now and then the model writes no JSON at all (about 1 router call in 80 in the eval); asked again, it does.
  const response = await call(key, messages, ask, extra).catch((error: unknown) => {
    if (error instanceof ProviderError && UNWRITTEN.has(error.code)) return call(key, messages, ask, extra);
    throw error;
  });
  const body = (await response.json()) as { choices: Array<{ message: { content: string }; finish_reason: string }>; usage: RawUsage };
  const choice = body.choices[0]!;
  ask.meter(usage(modelFor(key, ask), body.usage, choice.finish_reason, started));
  return JSON.parse(choice.message.content) as T;
}

/** Server-sent events in, the text of each `delta` out; the usage, sent last, to `done`. */
export function serverSentText(done: (usage: RawUsage, finish: string) => void): TransformStream<string, string> {
  let buffer = "";
  let finish = "";
  return new TransformStream({
    transform(chunk, out) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        const chunk = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>; usage?: RawUsage | null };
        const choice = chunk.choices?.[0];
        if (choice?.finish_reason) finish = choice.finish_reason;
        if (chunk.usage) done(chunk.usage, finish);
        if (choice?.delta?.content) out.enqueue(choice.delta.content);
      }
    },
  });
}
