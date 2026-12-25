import { NextResponse } from "next/server";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { listFiles, removeFiles, sharedBody, sharedQuery, signUpload, WEDDING_BUCKET } from "@/lib/planner/files";
import { asAccount, fail } from "@/lib/server/asAccount";
import { check } from "@/lib/server/check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The wedding's shared files, and whether it has a planner to share them with. */
export const GET = (request: Request) =>
  asAccount(request, check(sharedQuery, Object.fromEntries(new URL(request.url).searchParams)), async (client, { account, wedding }) => {
    // Throws for anyone not on the wedding.
    const people = await accountsStore(client).peopleOf(wedding, account);
    const files = await listFiles(client, WEDDING_BUCKET, wedding);
    return NextResponse.json({ planned: people.some((person) => person.role === "planner"), files }, { headers: { "cache-control": "no-store" } });
  });

export const POST = async (request: Request) =>
  asAccount(request, check(sharedBody, await request.json().catch(() => null)), async (client, { wedding, name }) => {
    const signed = await signUpload(client, WEDDING_BUCKET, `${wedding}/${name}`);
    return "refused" in signed ? fail(signed.refused, 409) : NextResponse.json(signed);
  });

export const DELETE = async (request: Request) =>
  asAccount(request, check(sharedBody, await request.json().catch(() => null)), async (client, { wedding, name }) => {
    await removeFiles(client, WEDDING_BUCKET, [`${wedding}/${name}`]);
    return NextResponse.json({ removed: name });
  });
