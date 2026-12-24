import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Signed in, and still as the account the page was opened under: another tab may have changed it. */
export async function asAccount<T extends { account: string }>(
  request: Request,
  input: { ok: true; value: T } | { ok: false; error: string },
  run: (client: Client, value: T) => Promise<NextResponse>,
) {
  const path = new URL(request.url).pathname;
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return fail("Sign in first.", 401);
    if (!input.ok) return fail(input.error, 400);
    if (input.value.account !== user.id) return fail("You are signed in to a different account now. Reload the page.", 409);
    if (request.method !== "GET" && !allow(`files:${user.id}`, WRITE_LIMIT)) {
      return fail("Too many changes. Wait a while and try again.", 429);
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, input.value);
  } catch (error) {
    requestLog(request).error({ err: error }, `${request.method} ${path}`);
    return fail("Something went wrong. Please try again.", 500);
  }
}
