import { NextResponse } from "next/server";
import { CALCULATOR_TOOLS, callCalculator } from "@/lib/connector/calculators";
import { allow, CALCULATOR_LIMIT } from "@/lib/server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Knotwork's calculators as an MCP server anyone's AI can add, with no
 * sign-in: kept apart from /api/mcp, whose 401 is what starts sign-in there.
 */
const VERSIONS = ["2025-03-26", "2025-06-18", "2025-11-25"];

type Id = string | number | null;
const reply = (id: Id, result: unknown) => NextResponse.json({ jsonrpc: "2.0", id, result });
const fault = (id: Id, code: number, message: string, status = 200) =>
  NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });

export async function POST(request: Request) {
  // shortcut: trusts x-forwarded-for, which Vercel sets itself; behind another proxy, read that proxy's header instead.
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(`calculators:${visitor}`, CALCULATOR_LIMIT)) return fault(null, -32000, "Too many requests. Wait a minute.", 429);

  let message: { id?: Id; method?: unknown; params?: Record<string, unknown> };
  try {
    message = await request.json();
  } catch {
    return fault(null, -32700, "Not JSON.", 400);
  }
  if (typeof message !== "object" || message === null || Array.isArray(message) || typeof message.method !== "string") {
    return fault(null, -32600, "One JSON-RPC request per POST.", 400);
  }
  if (message.id === undefined) return new NextResponse(null, { status: 202 });
  const id = message.id;

  switch (message.method) {
    case "initialize": {
      const asked = message.params?.["protocolVersion"];
      return reply(id, {
        protocolVersion: typeof asked === "string" && VERSIONS.includes(asked) ? asked : VERSIONS.at(-1),
        capabilities: { tools: {} },
        serverInfo: { name: "knotwork-calculators", version: "1.0.0" },
        instructions: "Free wedding calculators from Knotwork, an open-source wedding planner. Each answer has a page link: give it to the person.",
      });
    }
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, { tools: CALCULATOR_TOOLS });
    case "tools/call": {
      const result = callCalculator(String(message.params?.["name"]), message.params?.["arguments"]);
      return reply(id, { content: [{ type: "text", text: result.text }], isError: result.isError });
    }
    default:
      return fault(id, -32601, `Knotwork's calculators have no ${message.method}.`);
  }
}

export function GET() {
  return new NextResponse(null, { status: 405, headers: { allow: "POST" } });
}
