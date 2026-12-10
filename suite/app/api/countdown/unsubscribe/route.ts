import { z } from "zod";
import { NextResponse } from "next/server";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { unsubscribe } from "@/lib/countdown/store";
import { requestLog } from "@/lib/server/log";

/**
 * One click, no sign-in: the token in each email is the key. POST is what mail
 * apps call from the List-Unsubscribe header; GET is the link in the body.
 * Unknown and already-used tokens answer the same, so it tells nobody anything.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function stop(request: Request): Promise<void> {
  const token = z.uuid().safeParse(new URL(request.url).searchParams.get("token"));
  if (!token.success) throw new Response("That is not an unsubscribe link.", { status: 400 });
  const admin = adminDocumentsClient();
  if (!admin) throw new Response("Not set up.", { status: 501 });
  await unsubscribe(admin, token.data);
}

async function handle(request: Request, reply: () => Response): Promise<Response> {
  try {
    await stop(request);
    return reply();
  } catch (error) {
    if (error instanceof Response) return error;
    requestLog(request).error({ err: error }, "[countdown] unsubscribe");
    return new Response("Something went wrong. Please try again.", { status: 500 });
  }
}

export const POST = (request: Request) => handle(request, () => new Response(null, { status: 204 }));

export const GET = (request: Request) =>
  handle(
    request,
    () =>
      new NextResponse("<!doctype html><meta charset=utf-8><title>Unsubscribed</title><p>Done. Knotwork will not send you countdown emails. You can turn them back on in Settings.</p>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
  );
