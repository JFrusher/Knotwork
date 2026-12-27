import { env } from "@/lib/env";

/**
 * A push to the owner's phone through ntfy.sh. It leaves our servers, so it
 * carries counts and fixed words only: never a name, an address or anything typed.
 */
export async function notify(alert: { title: string; message: string }): Promise<void> {
  const { NTFY_TOPIC } = env();
  if (!NTFY_TOPIC) return;
  const response = await fetch("https://ntfy.sh/", {
    method: "POST",
    body: JSON.stringify({ topic: NTFY_TOPIC, ...alert }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`ntfy answered ${response.status}`);
}
