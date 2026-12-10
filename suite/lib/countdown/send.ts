import { env } from "@/lib/env";

/** One countdown email through Resend. Throws on any failure, so the caller leaves the step unsent for tomorrow. */
export async function sendCountdown(args: { to: string; subject: string; text: string; html: string; unsubscribeUrl: string; key: string }): Promise<void> {
  const { RESEND_API_KEY, COUNTDOWN_FROM } = env();
  if (!RESEND_API_KEY || !COUNTDOWN_FROM) throw new Error("Countdown email is not configured: set RESEND_API_KEY and COUNTDOWN_FROM.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${RESEND_API_KEY}`,
      "content-type": "application/json",
      // The same step for the same person is one email, even if the cron retries after a failed save.
      "idempotency-key": args.key,
    },
    body: JSON.stringify({
      from: COUNTDOWN_FROM,
      to: [args.to],
      subject: args.subject,
      text: args.text,
      html: args.html,
      headers: { "List-Unsubscribe": `<${args.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
}
