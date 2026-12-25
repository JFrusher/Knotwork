import { NextResponse } from "next/server";
import { fileBody, shareFile } from "@/lib/planner/files";
import { asAccount, fail } from "@/lib/server/asAccount";
import { check } from "@/lib/server/check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Moves one private file to the wedding's shared ones. The record says which wedding; the database, who may. */
export const POST = async (request: Request) =>
  asAccount(request, check(fileBody, await request.json().catch(() => null)), async (client, { account, folder: id, name }) => {
    const { data, error } = await client.from("planner_clients").select("wedding_id").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    const wedding = (data as { wedding_id: string | null } | null)?.wedding_id;
    if (!wedding) return fail("They have no wedding yet, so there is nobody to share it with.", 409);
    const shared = await shareFile(client, `${account}/${id}/${name}`, `${wedding}/${name}`);
    return shared ? fail(shared.refused, 409) : NextResponse.json({ shared: name });
  });
