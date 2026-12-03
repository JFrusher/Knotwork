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

export async function complete(apiKey: string, messages: Message[]): Promise<string> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, messages }),
  });
  if (!response.ok) throw new ProviderError(response.status, response.status === 429 || response.status >= 500);

  const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Assistant provider answered without a message.");
  return content;
}
