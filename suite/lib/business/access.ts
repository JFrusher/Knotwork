import { cache } from "react";
import { notFound } from "next/navigation";
import { currentUser, serverClient } from "@/lib/accounts/serverClient";
import { switchedOn } from "@/lib/switches";

export type BusinessKind = "venue" | "supplier" | "planner";

/**
 * What kinds of business the person looking is, for a screen under `/business`.
 * Null for nobody signed in: the screen then only asks them to. Anyone signed
 * in without the switch or a kind gets "not found". This decides what is shown,
 * never what can be read: a kind is the account's own claim.
 */
export const businessKinds = cache(async (): Promise<BusinessKind[] | null> => {
  const user = await currentUser({ inPage: true });
  if (!user) return null;
  if (!(await switchedOn("business", user))) notFound();
  const client = (await serverClient({ inPage: true }))!;
  const { data, error } = await client.from("business_accounts").select("kind").eq("user_id", user.id);
  if (error) throw new Error(error.message);
  if (data.length === 0) notFound();
  return data.map((row) => row.kind as BusinessKind);
});

/** For one kind's screen: false for nobody signed in, "not found" for an account of another kind. */
export async function isBusiness(kind: BusinessKind): Promise<boolean> {
  const kinds = await businessKinds();
  if (kinds && !kinds.includes(kind)) notFound();
  return kinds !== null;
}
