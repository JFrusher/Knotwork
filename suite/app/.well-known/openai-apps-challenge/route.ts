import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** OpenAI's check that the ChatGPT app's domain is ours: the token, as plain text. */
export function GET() {
  const token = env().OPENAI_APPS_CHALLENGE;
  if (!token) return new Response("Not set up.", { status: 404 });
  return new Response(token, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
