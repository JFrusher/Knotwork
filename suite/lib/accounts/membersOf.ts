import type { PersonRecord } from "./store";

/** Who is on a wedding, with addresses. Rejects with the server's own words. */
export async function membersOf(weddingId: string): Promise<PersonRecord[]> {
  const response = await fetch(`/api/accounts/members?wedding=${encodeURIComponent(weddingId)}`);
  const reply = (await response.json().catch(() => null)) as { people?: PersonRecord[]; error?: string } | null;
  if (!response.ok || !reply?.people) throw new Error(reply?.error ?? "Their email addresses could not be read.");
  return reply.people;
}
