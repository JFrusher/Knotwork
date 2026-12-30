import { liveOrigin } from "@/lib/moved";
import type { Role } from "./store";

/** A new link that lets one person join this wedding: once, for 14 days. */
export async function createInviteLink(weddingId: string, role: Role): Promise<string> {
  const response = await fetch("/api/accounts/invite", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ weddingId, role }),
  });
  const body = (await response.json().catch(() => null)) as { error?: string; token?: string } | null;
  if (!response.ok || !body?.token) throw new Error(body?.error ?? "Could not make the invite.");
  return `${liveOrigin()}/invite/${body.token}`;
}
