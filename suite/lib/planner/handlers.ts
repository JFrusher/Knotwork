import { z } from "zod";
import { check } from "@/lib/server/check";
import { clientSchema } from "./clients";
import type { ClientStore } from "./store";

interface Reply {
  status: number;
  body: unknown;
}

export async function listHandler(store: ClientStore, owner: string): Promise<Reply> {
  return { status: 200, body: { clients: await store.list(owner) } };
}

/** A page names the account it was opened under: another tab may have changed it since. */
const account = z.string().min(1);
const otherAccount: Reply = { status: 409, body: { error: "You are signed in to a different account now. Reload the page." } };

const changed: Reply = { status: 409, body: { error: "This record changed in another tab. Reload the page to see it." } };

export async function saveHandler(store: ClientStore, owner: string, body: unknown): Promise<Reply> {
  const input = check(clientSchema.extend({ account }), body);
  if (!input.ok) return { status: 400, body: { error: input.error } };
  if (!input.value.weddingId && !input.value.content.name) return { status: 400, body: { error: "Give them a name." } };
  const { account: from, ...record } = input.value;
  if (from !== owner) return otherAccount;
  const saved = await store.save(owner, record);
  return saved
    ? { status: 200, body: { client: saved } }
    : changed;
}

/** Their files go first: a failure there keeps the record, so trying again works. */
export async function removeHandler(store: ClientStore, owner: string, body: unknown, removeFiles: (clientId: string) => Promise<void>): Promise<Reply> {
  const input = check(z.object({ id: z.uuid(), version: z.number().int(), account }), body);
  if (!input.ok) return { status: 400, body: { error: input.error } };
  if (input.value.account !== owner) return otherAccount;
  // Checked before the files go, so a stale tab takes nothing.
  if (!(await store.list(owner)).some((c) => c.id === input.value.id && c.version === input.value.version)) return changed;
  await removeFiles(input.value.id);
  return (await store.remove(owner, input.value.id, input.value.version)) ? { status: 200, body: { removed: input.value.id } } : changed;
}
