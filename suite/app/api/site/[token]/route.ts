import { guestRead } from "@/lib/site/guestRead";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The sealed page. Nothing once taken down, or a month after the wedding. */
export const GET = (request: Request, { params }: { params: Promise<{ token: string }> }) =>
  guestRead(request, params, "/api/site/[token]", (store, token) => store.read(token));
