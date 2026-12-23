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

export async function saveHandler(store: ClientStore, owner: string, body: unknown): Promise<Reply> {
  const input = check(clientSchema, body);
  if (!input.ok) return { status: 400, body: { error: input.error } };
  if (!input.value.weddingId && !input.value.content.name) return { status: 400, body: { error: "Give them a name." } };
  await store.save(owner, input.value);
  return { status: 200, body: { client: input.value } };
}

export async function removeHandler(store: ClientStore, owner: string, body: unknown): Promise<Reply> {
  const input = check(z.object({ id: z.uuid() }), body);
  if (!input.ok) return { status: 400, body: { error: input.error } };
  return (await store.remove(owner, input.value.id))
    ? { status: 200, body: { removed: input.value.id } }
    : { status: 404, body: { error: "That client is not on your list." } };
}
