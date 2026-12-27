import { reportError } from "@/lib/sentry/report";

/** Tell the server a venue page or card was opened or used. `link` is its API address. Nobody waits for it. */
export function countPartner(link: string, used: boolean): void {
  void fetch(link, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ used }), keepalive: true }).catch((cause) =>
    reportError(cause, "counting a partner page"),
  );
}
