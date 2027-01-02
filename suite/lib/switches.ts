import { flagsClient } from "@vercel/flags-core";
import { onVercel } from "./env";

/** Every switch in the app. Each needs a boolean flag of the same name in the Vercel dashboard (project, Flags). */
export type Switch = "switch-check" | "tables" | "business" | "seating" | "own-artwork";

/**
 * Whether a new feature is on for this person. Vercel Flags holds who sees it
 * (targeted by `user.email`, or a share of weddings by `wedding.id`, so both
 * partners see the same), so it changes without a release. The rules are
 * checked here on our server: neither is sent to Vercel.
 */
export async function switchedOn(name: Switch, user: { email: string | null } | null, weddingId?: string | null): Promise<boolean> {
  // The switches live on Vercel. With VERCEL unset (local, CI, self-hosted) only those named in SWITCHES_ON are on.
  if (!onVercel()) return (process.env.SWITCHES_ON ?? "").split(",").includes(name);
  const { value, errorMessage } = await flagsClient.evaluate<boolean>(name, undefined, {
    user: user?.email ? { email: user.email.toLowerCase() } : {},
    ...(weddingId ? { wedding: { id: weddingId } } : {}),
  });
  if (value === undefined) throw new Error(`Feature switch "${name}" could not be read: ${errorMessage}`);
  return value;
}
