"use client";

import { useEffect, useState } from "react";
import type { OAuthAuthorizationDetails } from "@supabase/supabase-js";
import { browserClient } from "@/lib/accounts/browserClient";
import { AuthCard, BIG, Problem } from "@/components/auth/AuthCard";

/**
 * Where Supabase's OAuth server sends someone when an app — Claude, through
 * the Knotwork connector — asks to use their account. They see who is asking
 * and what it may do, and allow or refuse. Signed out, they sign in first and
 * come back here.
 */
export default function ConsentPage() {
  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("authorization_id");
    const client = browserClient();
    if (!id || !client) {
      setProblem("This link is not a request from an app. Start again from the app you were connecting.");
      return;
    }
    void (async () => {
      const { data: session } = await client.auth.getUser();
      if (!session.user) {
        const back = `${window.location.pathname}${window.location.search}`;
        window.location.replace(`/login?next=${encodeURIComponent(back)}`);
        return;
      }
      const { data, error } = await client.auth.oauth.getAuthorizationDetails(id);
      if (error) return setProblem(error.message);
      // Already allowed before, for the same access: straight back to the app.
      if ("redirect_url" in data) return window.location.replace(data.redirect_url);
      setDetails(data);
    })();
  }, []);

  async function decide(allow: boolean) {
    const client = browserClient();
    if (!client || !details) return;
    setBusy(true);
    const auth = client.auth.oauth;
    const { error } = allow ? await auth.approveAuthorization(details.authorization_id) : await auth.denyAuthorization(details.authorization_id);
    if (error) {
      setBusy(false);
      setProblem(error.message);
    }
    // On success the browser is already on its way back to the app.
  }

  if (problem) {
    return (
      <AuthCard eyebrow="Connect an app" title="That didn't work">
        <Problem>{problem}</Problem>
      </AuthCard>
    );
  }
  if (!details) return <div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-2xl bg-stone" />;

  const name = details.client.name || "An app";
  return (
    <AuthCard eyebrow="Connect an app" title={`${name} wants to use your Knotwork`} lede={<>Signed in as <span className="font-medium text-charcoal">{details.user.email}</span>.</>}>
      {/* The app picked its own name; the address is what Knotwork can vouch for. */}
      <p className="mb-4 text-sm text-charcoal">
        If you allow it, you are sent to <span className="break-all font-medium">{details.redirect_uri}</span>. Only allow it if you recognise that address.
      </p>
      <ul className="space-y-2 text-sm text-slate">
        <li>It can read and change your wedding, as you can.</li>
        <li>It can write messages into To send. It cannot send them: only you can, by pressing Send.</li>
        <li>You can take this back at any time on your account page.</li>
      </ul>
      <div className="mt-7 space-y-3">
        <button type="button" disabled={busy} onClick={() => void decide(true)} className={BIG.primary}>
          Allow {name}
        </button>
        <button type="button" disabled={busy} onClick={() => void decide(false)} className={BIG.quiet}>
          Don&rsquo;t allow
        </button>
      </div>
    </AuthCard>
  );
}
