import { flagsClient } from "@vercel/flags-core";
import { onVercel } from "./env";

/** Every switch in the app. Each needs a boolean flag of the same name in the Vercel dashboard (project, Flags). */
export type Switch = "switch-check" | "tables" | "business";

/**
 * Whether a new feature is on for this person. Vercel Flags holds who sees it
 * (targeted by `user.email`), so it changes without a release. The rules are
 * checked here on our server: the email is not sent to Vercel.
 */
export async function switchedOn(name: Switch, user: { email: string | null } | null): Promise<boolean> {
  // The switches live on Vercel. With VERCEL unset (local, CI, self-hosted) only those named in SWITCHES_ON are on.
  if (!onVercel()) return (process.env.SWITCHES_ON ?? "").split(",").includes(name);
  const { value, errorMessage } = await flagsClient.evaluate<boolean>(name, undefined, { user: user?.email ? { email: user.email.toLowerCase() } : {} });
  if (value === undefined) throw new Error(`Feature switch "${name}" could not be read: ${errorMessage}`);
  return value;
}
