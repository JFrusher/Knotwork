import { guestRead } from "@/lib/site/guestRead";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The sealed cover photo, on its own so the words are not kept waiting for it. */
export const GET = (request: Request, { params }: { params: Promise<{ token: string }> }) =>
  guestRead(request, params, "/api/site/[token]/photo", (store, token) => store.readPhoto(token));
