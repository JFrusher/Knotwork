import { NextResponse } from "next/server";
import { fileBody, fileQuery, listFiles, PLANNER_BUCKET, removeFiles, signUpload } from "@/lib/planner/files";
import { asAccount, fail } from "@/lib/server/asAccount";
import { check } from "@/lib/server/check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The files kept for one client or supplier. */
export const GET = (request: Request) =>
  asAccount(request, check(fileQuery, Object.fromEntries(new URL(request.url).searchParams)), async (client, { account, folder: id }) =>
    NextResponse.json({ files: await listFiles(client, PLANNER_BUCKET, `${account}/${id}`) }),
  );

/** Somewhere to put one file. The bytes go straight to storage, past the function's size limit. */
export const POST = async (request: Request) =>
  asAccount(request, check(fileBody, await request.json().catch(() => null)), async (client, { account, folder: id, name }) => {
    const signed = await signUpload(client, PLANNER_BUCKET, `${account}/${id}/${name}`);
    return "refused" in signed ? fail(signed.refused, 409) : NextResponse.json(signed);
  });

export const DELETE = async (request: Request) =>
  asAccount(request, check(fileBody, await request.json().catch(() => null)), async (client, { account, folder: id, name }) => {
    await removeFiles(client, PLANNER_BUCKET, [`${account}/${id}/${name}`]);
    return NextResponse.json({ removed: name });
  });
