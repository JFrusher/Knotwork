import { NextResponse } from "next/server";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { fileBody, fileQuery, listFiles, removeFiles, signUpload } from "@/lib/planner/files";
import { check } from "@/lib/server/check";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Signed in, and still as the account the page was opened under: another tab may have changed it. */
async function signedIn<T extends { account: string }>(
  request: Request,
  input: { ok: true; value: T } | { ok: false; error: string },
  run: (client: Client, value: T) => Promise<NextResponse>,
) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return fail("Sign in first.", 401);
    if (!input.ok) return fail(input.error, 400);
    if (input.value.account !== user.id) return fail("You are signed in to a different account now. Reload the page.", 409);
    if (request.method !== "GET" && !allow(`planner:files:${user.id}`, WRITE_LIMIT)) {
      return fail("Too many changes. Wait a while and try again.", 429);
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, input.value);
  } catch (error) {
    requestLog(request).error({ err: error }, `[planner] ${request.method} /api/planner/files`);
    return fail("Something went wrong. Please try again.", 500);
  }
}

/** The files kept for one client. */
export const GET = (request: Request) =>
  signedIn(request, check(fileQuery, Object.fromEntries(new URL(request.url).searchParams)), async (client, { account, client: id }) =>
    NextResponse.json({ files: await listFiles(client, account, id) }),
  );

/** Somewhere to put one file. The bytes go straight to storage, past the function's size limit. */
export const POST = async (request: Request) =>
  signedIn(request, check(fileBody, await request.json().catch(() => null)), async (client, { account, client: id, name }) => {
    const signed = await signUpload(client, `${account}/${id}/${name}`);
    return "refused" in signed ? fail(signed.refused, 409) : NextResponse.json(signed);
  });

export const DELETE = async (request: Request) =>
  signedIn(request, check(fileBody, await request.json().catch(() => null)), async (client, { account, client: id, name }) => {
    await removeFiles(client, [`${account}/${id}/${name}`]);
    return NextResponse.json({ removed: name });
  });
