import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { adminDocumentsClient, documentStore } from "@/lib/documents/supabaseStore";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { appUser } from "@/lib/connector/auth";
import { callTool, TOOLS } from "@/lib/connector/tools";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Knotwork as a connector for Claude: MCP over Streamable HTTP, answering
 * each request with plain JSON, keeping no session. Claude signs in through
 * Supabase's OAuth server and the consent page; every call here re-checks the
 * token, the person, and that the wedding is theirs. Nothing here sends.
 */
const VERSIONS = ["2025-03-26", "2025-06-18", "2025-11-25"];

const INSTRUCTIONS =
  "Knotwork holds a couple's wedding: guests, seating, the day's timeline, suppliers and helpers. " +
  "Start with list_weddings, then read_wedding. To change the wedding, prefer plan_change, show the couple its steps, then make_change; use edit_wedding only for what no change covers. Emails and phone numbers are never shown to you. " +
  "You cannot send anything. draft_message puts a message in the couple's To send tray, and one of them reads it and presses Send.";

type Id = string | number | null;
const reply = (id: Id, result: unknown) => NextResponse.json({ jsonrpc: "2.0", id, result });
const fault = (id: Id, code: number, message: string, status = 200) =>
  NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });

function unauthorized(request: Request) {
  const metadata = `${new URL(request.url).origin}/.well-known/oauth-protected-resource/api/mcp`;
  return new NextResponse(JSON.stringify({ error: "Connect Knotwork in Claude to sign in." }), {
    status: 401,
    headers: { "content-type": "application/json", "www-authenticate": `Bearer resource_metadata="${metadata}"` },
  });
}

export async function POST(request: Request) {
  const admin = adminDocumentsClient();
  if (!admin || !env().SUPABASE_URL) return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });

  const userId = await appUser(admin, request.headers.get("authorization"));
  if (!userId) return unauthorized(request);

  let message: { id?: Id; method?: unknown; params?: Record<string, unknown> };
  try {
    message = await request.json();
  } catch {
    return fault(null, -32700, "Not JSON.", 400);
  }
  if (typeof message !== "object" || message === null || Array.isArray(message) || typeof message.method !== "string") {
    return fault(null, -32600, "One JSON-RPC request per POST.", 400);
  }
  // A notification wants no answer.
  if (message.id === undefined) return new NextResponse(null, { status: 202 });
  const id = message.id;

  try {
    switch (message.method) {
      case "initialize": {
        const asked = message.params?.["protocolVersion"];
        return reply(id, {
          protocolVersion: typeof asked === "string" && VERSIONS.includes(asked) ? asked : VERSIONS.at(-1),
          capabilities: { tools: {} },
          serverInfo: { name: "knotwork", version: "1.0.0" },
          instructions: INSTRUCTIONS,
        });
      }
      case "ping":
        return reply(id, {});
      case "tools/list":
        return reply(id, { tools: TOOLS });
      case "tools/call": {
        if (!allow(`connector:${userId}`, WRITE_LIMIT)) return fault(id, -32000, "Too many requests. Wait a minute.");
        const now = new Date();
        const result = await callTool(
          { userId, accounts: accountsStore(admin), documents: documentStore(admin), today: now.toISOString().slice(0, 10), now: now.toISOString() },
          String(message.params?.["name"]),
          message.params?.["arguments"],
        );
        return reply(id, { content: [{ type: "text", text: result.text }], isError: result.isError });
      }
      default:
        return fault(id, -32601, `Knotwork has no ${message.method}.`);
    }
  } catch (error) {
    requestLog(request).error({ err: error }, `[mcp] ${message.method}`);
    return fault(id, -32603, "Something went wrong in Knotwork. Try again.");
  }
}

/** No server-sent stream: every answer comes back on its POST. */
export function GET() {
  return new NextResponse(null, { status: 405, headers: { allow: "POST" } });
}
