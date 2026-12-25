import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { NEW_PAGE, pageSchema, photoSchema, slugSchema } from "@/lib/planner/page";
import { asAccount, fail } from "@/lib/server/asAccount";
import { check } from "@/lib/server/check";
import { requestLog } from "@/lib/server/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const account = z.string().min(1);

/** The planner's own page, its photos and the enquiries waiting. */
export async function GET(request: Request) {
  try {
    if (!accountsConfigured()) return fail("Accounts are not set up on this deployment.", 501);
    const user = await currentUser();
    if (!user) return fail("Sign in first.", 401);
    const client = await serverClient();
    if (!client) return fail("Accounts are not set up on this deployment.", 501);
    const [page, photos, enquiries] = await Promise.all([
      client.from("planner_pages").select("slug, content, published").eq("owner", user.id).maybeSingle(),
      client.from("planner_page_photos").select("id, image, alt").eq("owner", user.id).order("created_at"),
      client.from("planner_enquiries").select("id, names, date, venue, contact, message").eq("owner", user.id).order("sent_at"),
    ]);
    const error = page.error ?? photos.error ?? enquiries.error;
    if (error) throw new Error(error.message);
    const kept = page.data as { slug: string; content: unknown; published: boolean } | null;
    return NextResponse.json(
      {
        account: user.id,
        slug: kept?.slug ?? "",
        published: kept?.published ?? false,
        page: kept ? pageSchema.parse(kept.content) : NEW_PAGE,
        photos: photos.data,
        enquiries: enquiries.data,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    requestLog(request).error({ err: error }, "[planner] GET /api/planner/page");
    return fail("Something went wrong. Please try again.", 500);
  }
}

export async function PUT(request: Request) {
  const input = check(z.object({ account, slug: slugSchema, published: z.boolean(), page: pageSchema }), await request.json().catch(() => null));
  return asAccount(request, input, async (client, { account: owner, slug, published, page }) => {
    if (published) {
      // The public page is read joined to the brand: without one it saves as shown and nobody can see it.
      const brand = await client.from("planner_brands").select("owner").eq("owner", owner).maybeSingle();
      if (brand.error) throw new Error(brand.error.message);
      if (!brand.data) return fail("Add your business name under “Your name and logo” first, then show your page.", 409);
    }
    const { error } = await client.from("planner_pages").upsert({ owner, slug, published, content: page });
    if (error?.code === "23505") return fail("Another planner has that address. Try another.", 409);
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });
}

/** A new photo. */
export async function POST(request: Request) {
  const input = check(photoSchema.extend({ account }), await request.json().catch(() => null));
  return asAccount(request, input, async (client, { account: owner, image, alt }) => {
    const { error } = await client.from("planner_page_photos").insert({ owner, image, alt });
    // The table's own limit.
    if (error?.code === "P0001") return fail(error.message, 409);
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });
}

/** Takes down one photo, or one enquiry once dealt with. */
export async function DELETE(request: Request) {
  const input = check(z.object({ account, kind: z.enum(["photo", "enquiry"]), id: z.uuid() }), await request.json().catch(() => null));
  return asAccount(request, input, async (client, { kind, id }) => {
    const { error } = await client.from(kind === "photo" ? "planner_page_photos" : "planner_enquiries").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });
}
