import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Where Claude learns that Knotwork's connector signs in through our Supabase (RFC 9728). */
export function GET(request: Request) {
  const { SUPABASE_URL } = env();
  if (!SUPABASE_URL) return NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
  return NextResponse.json({
    resource: `${new URL(request.url).origin}/api/mcp`,
    authorization_servers: [`${SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ["header"],
    resource_name: "Knotwork",
  });
}
