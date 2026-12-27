"use client";

import type { Confirm } from "@/components/ui/Confirm";
import { browserClient } from "./browserClient";
import { captchaToken } from "./captcha";

/**
 * Put this device's wedding on an account with no email, so a link has
 * somewhere to live. The account is anonymous: only this browser holds it,
 * until an email is added in Settings, which keeps the same account.
 *
 * "cancelled" when the person says no. Throws on anything else that stops it.
 */
export async function startWithoutSigningUp(confirm: Confirm): Promise<"started" | "cancelled"> {
  const client = browserClient();
  if (!client) throw new Error("Accounts are not set up on this deployment.");
  const { data: existing } = await client.auth.getUser();
  if (existing.user) throw new Error("You are signed in already. Open or start a wedding in Settings, Account.");

  const yes = await confirm({
    title: "Make a link without signing up?",
    body: "A link has to live on our server, so your wedding goes there too, on an account with no email. Only this browser can open it. Add your email in Settings to keep it if you clear this browser or change device.",
    action: "Make the account",
  });
  if (!yes) return "cancelled";

  const { error } = await client.auth.signInAnonymously({ options: { captchaToken: (await captchaToken()) ?? undefined } });
  if (error) throw new Error(`The account could not be made: ${error.message}`);
  const response = await fetch("/api/accounts/weddings", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "partner" }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "The wedding could not be put on the account.");
  }
  // A full load: sync starts as the app loads, and only now is there a wedding for it.
  window.location.reload();
  return "started";
}
