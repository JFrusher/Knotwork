import { NextResponse } from "next/server";
import { z } from "zod";
import { accountsConfigured } from "@/lib/env";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { accountsStore } from "@/lib/accounts/supabaseStore";
import { check } from "@/lib/server/check";
import { allow, WRITE_LIMIT } from "@/lib/server/rateLimit";
import { requestLog } from "@/lib/server/log";
import type { Questions } from "@/lib/questions/questions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Client = NonNullable<Awaited<ReturnType<typeof serverClient>>>;

const unconfigured = () => NextResponse.json({ error: "Accounts are not set up on this deployment." }, { status: 501 });

const option = z.object({ label: z.string().trim().min(1).max(100), price: z.number().min(0).max(10_000_000).nullable() });
const asked = z.object({ wedding: z.uuid(), question: z.string().trim().min(1).max(300), options: z
  .array(option)
  .min(2)
  .max(3)
  .refine((all) => new Set(all.map((o) => o.label)).size === all.length, "Give each choice its own name.")
  .nullable() });
const answered = z.object({ id: z.uuid(), answer: z.string().trim().min(1).max(2000) });
const gone = z.object({ id: z.uuid() });

async function signedIn(request: Request, run: (client: Client, user: string) => Promise<Response>) {
  try {
    if (!accountsConfigured()) return unconfigured();
    const user = await currentUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (request.method !== "GET" && !allow(`questions:${user.id}`, WRITE_LIMIT)) {
      return NextResponse.json({ error: "Too many saves. Wait a while and try again." }, { status: 429 });
    }
    const client = await serverClient();
    if (!client) return unconfigured();
    return await run(client, user.id);
  } catch (error) {
    requestLog(request).error({ err: error }, `[questions] ${request.method} /api/questions`);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Validates the body, then lets the database decide who may. */
const write = <T>(schema: z.ZodType<T>, run: (client: Client, value: T) => PromiseLike<{ error: { message: string; code?: string } | null }>) => (request: Request) =>
  signedIn(request, async (client) => {
    const input = check(schema, await request.json().catch(() => null));
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    const { error } = await run(client, input.value);
    // P0001 is `answer_question` refusing: in practice the question was removed while they had it open.
    if (error?.code === "P0001") return NextResponse.json({ error: "That question is no longer there to answer. Your answer was not saved." }, { status: 409 });
    if (error) throw new Error(error.message);
    return NextResponse.json({});
  });

export const GET = (request: Request) =>
  signedIn(request, async (client, user) => {
    const wedding = z.uuid().safeParse(new URL(request.url).searchParams.get("wedding"));
    if (!wedding.success) return NextResponse.json({ error: "That is not a wedding." }, { status: 400 });
    // Throws for anyone not on the wedding, so the caller is in the list.
    const people = await accountsStore(client).peopleOf(wedding.data, user);
    const { data, error } = await client.from("wedding_questions").select("id, question, answer, options").eq("wedding_id", wedding.data).order("asked_at");
    if (error) throw new Error(error.message);
    const reply: Questions = {
      role: people.find((person) => person.userId === user)!.role,
      planned: people.some((person) => person.role === "planner"),
      questions: data as Questions["questions"],
    };
    return NextResponse.json(reply, { headers: { "cache-control": "no-store" } });
  });

export const POST = write(asked, (client, { wedding, ...row }) => client.from("wedding_questions").insert({ wedding_id: wedding, ...row }));
export const PATCH = write(answered, (client, { id, answer }) => client.rpc("answer_question", { p_id: id, p_answer: answer }));
export const DELETE = write(gone, (client, { id }) => client.from("wedding_questions").delete().eq("id", id));
