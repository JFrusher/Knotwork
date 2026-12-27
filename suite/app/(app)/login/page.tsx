"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Fingerprint, Mail } from "lucide-react";
import { callbackUrl } from "@/lib/accounts/callbackUrl";
import { captchaToken } from "@/lib/accounts/captcha";
import { browserClient } from "@/lib/accounts/browserClient";
import { enabledProviders, type Provider } from "@/lib/accounts/providers";
import { AuthCard, BIG, BIG_FIELD, Problem } from "@/components/auth/AuthCard";
import { SignInFailed } from "@/components/shell/SignInFailed";
import { useFeedbackAsk } from "@/lib/feedback/ask";
import { reportError } from "@/lib/sentry/report";

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width={18} height={18} aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

/** The person closed the browser's passkey sheet, or the page did: nothing went wrong. */
function cancelled(error: { name?: string; code?: string; cause?: unknown }): boolean {
  const cause = error.cause as { name?: string } | undefined;
  return error.code === "ERROR_CEREMONY_ABORTED" || error.name === "AbortError" || cause?.name === "NotAllowedError" || cause?.name === "AbortError";
}

/** How long a sign-in step may take before asking what is wrong. */
const SLOW_SIGNIN_MS = 10_000;

type For = "couple" | "planner";

/**
 * Signing in and making an account are one step: a passkey, Google, or a
 * six-digit code by email. Whichever it is, it ends at `/auth/callback`,
 * which starts a new couple's wedding and goes on to the welcome.
 */
export default function LoginPage() {
  const client = browserClient();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [passkeys, setPasskeys] = useState(false);
  // Where the person was going: an invite, usually, or a planner's weddings.
  const [given, setGiven] = useState<string | null>(null);
  const [planning, setPlanning] = useState<For>("couple");
  const next = given ?? (planning === "planner" ? "/weddings" : null);
  const askForFeedback = useFeedbackAsk((s) => s.ask);
  const refusals = useRef(0);
  // The passkey autofill waiting on the email field, so the button can stop it first.
  const autofill = useRef<AbortController | null>(null);

  function finish() {
    setLeaving(true);
    window.location.assign(callbackUrl(next));
  }
  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    setGiven(new URLSearchParams(window.location.search).get("next"));
    setPasskeys(typeof window.PublicKeyCredential === "function");
    // Back from Google restores this page from the back/forward cache, buttons still held.
    const release = (event: PageTransitionEvent) => event.persisted && setLeaving(false);
    window.addEventListener("pageshow", release);
    return () => window.removeEventListener("pageshow", release);
  }, []);

  // The third error is more than a typo.
  useEffect(() => {
    if (error && ++refusals.current >= 3) askForFeedback("signin-failed");
  }, [error, askForFeedback]);

  /** A step that goes to the server: if it is still waiting after this long, the page is not working for them. The passkey sheet waits on the person, so it is not one. */
  async function fromServer<T>(call: Promise<T>): Promise<T> {
    const timer = setTimeout(() => askForFeedback("signin-slow"), SLOW_SIGNIN_MS);
    try {
      return await call;
    } finally {
      clearTimeout(timer);
    }
  }

  useEffect(() => {
    if (!client) return;
    enabledProviders()
      .then(setProviders)
      .catch((cause: unknown) => reportError(cause, "reading which sign-in providers are on"));
  }, [client]);

  // The planners page links here: someone already signed in goes straight on. Only to their weddings,
  // as any other way on can start a wedding for someone who has none. Replaced, so Back does not return.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("next") !== "/weddings") return;
    void client?.auth.getUser().then(({ data }) => data.user && window.location.replace(callbackUrl("/weddings")));
  }, [client]);

  // A saved passkey offered in the email field's own autofill, as the browser shows it.
  useEffect(() => {
    const conditional = window.PublicKeyCredential?.isConditionalMediationAvailable;
    if (!client || !conditional) return;
    let stopped = false;
    void (async () => {
      if (!(await conditional())) return;
      // The challenge lapses after five minutes while autofill waits on: ask again.
      while (!stopped) {
        autofill.current = new AbortController();
        const { signal } = autofill.current;
        const token = await captchaToken({ quiet: true });
        // Cloudflare wants a tap, and nobody asked for autofill: leave it to the buttons.
        if (token === null) return;
        const { data, error } = await client.auth.signInWithPasskey({
          options: { mediation: "conditional", signal, captchaToken: token },
        });
        if (stopped) return;
        if (data?.session) return finishRef.current();
        if (error && "code" in error && error.code === "webauthn_challenge_expired") continue;
        return;
      }
      // Autofill is offered, never asked for: nothing to show the person, but not silent either.
    })().catch((cause: unknown) => reportError(cause, "offering a saved passkey"));
    return () => {
      stopped = true;
      autofill.current?.abort();
    };
  }, [client]);

  useEffect(() => {
    if (resendIn === 0) return;
    const timer = window.setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  if (!client) {
    return (
      <AuthCard eyebrow="Knotwork" title="Sign in">
        <p className="text-slate">Accounts are not set up on this deployment. Everything still works without one.</p>
      </AuthCard>
    );
  }
  const auth = client.auth;

  /** A fresh token for one sign-in call. A check that fails is said on the page, and there is no call. */
  async function checked(): Promise<{ captchaToken: string | undefined } | null> {
    try {
      // Only a quiet call answers null.
      return { captchaToken: (await captchaToken()) ?? undefined };
    } catch (cause) {
      reportError(cause, "checking the visitor is a person");
      setError(cause instanceof Error ? cause.message : String(cause));
      return null;
    }
  }

  async function withPasskey() {
    setError(null);
    autofill.current?.abort();
    setBusy(true);
    const options = await checked();
    if (!options) return setBusy(false);
    const { data, error: passkeyError } = await auth.signInWithPasskey({ options });
    setBusy(false);
    if (data?.session) return finish();
    if (passkeyError && !cancelled(passkeyError)) setError("That passkey did not sign you in. Try again, or use your email.");
  }

  async function withGoogle() {
    setError(null);
    setLeaving(true);
    // Back through the callback, which exchanges the PKCE code server-side.
    const { error: oauthError } = await auth.signInWithOAuth({ provider: "google", options: { redirectTo: callbackUrl(next) } });
    if (oauthError) {
      setLeaving(false);
      setError(oauthError.message);
    }
  }

  async function sendCode() {
    setError(null);
    setBusy(true);
    const check = await checked();
    if (!check) return setBusy(false);
    const { error: sendError } = await fromServer(auth.signInWithOtp({ email, options: { emailRedirectTo: callbackUrl(next), ...check } }));
    setBusy(false);
    if (sendError) return setError(sendError.message);
    setSent(true);
    setCode("");
    setResendIn(30);
  }

  async function verify(token: string) {
    setError(null);
    setBusy(true);
    const { error: verifyError } = await fromServer(auth.verifyOtp({ email, token, type: "email" }));
    setBusy(false);
    if (verifyError) {
      setCode("");
      return setError("That code did not work. Check the latest email, or send a new one.");
    }
    finish();
  }

  function typed(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    // Six digits is the whole code: no button to find.
    if (digits.length === 6 && !busy) void verify(digits);
  }

  const held = busy || leaving;

  if (sent) {
    return (
      <AuthCard
        eyebrow="Check your email"
        title="Enter your code"
        lede={
          <>
            We emailed <span className="font-medium text-charcoal">{email}</span>. Type the six digits, or if the email has a link instead, open it in this browser. It can take a minute to arrive.
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.length === 6) void verify(code);
          }}
        >
          <input
            aria-label="Verification code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            pattern="[0-9]*"
            value={code}
            disabled={held}
            onChange={(event) => typed(event.target.value)}
            className={`${BIG_FIELD} text-center font-mono text-2xl tracking-[0.5em]`}
          />
          <button type="submit" className={BIG.primary} disabled={held || code.length !== 6}>
            {held ? "Signing you in…" : "Sign in"}
          </button>
          {error ? <Problem>{error}</Problem> : null}
        </form>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
          <button
            type="button"
            onClick={() => void sendCode()}
            disabled={held || resendIn > 0}
            className="text-slate underline hover:text-charcoal disabled:no-underline disabled:opacity-60"
          >
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setError(null);
            }}
            className="text-slate underline hover:text-charcoal"
          >
            Use a different email
          </button>
        </div>
      </AuthCard>
    );
  }

  const invited = given?.startsWith("/invite/");

  return (
    <AuthCard
      eyebrow="Knotwork"
      title={invited ? "Join the wedding" : "Welcome"}
      lede={
        invited
          ? "Sign in, or make an account in one step, and you are in."
          : "Sign in, or make an account. It is the same step, and there is no password."
      }
    >
      <SignInFailed />
      {given === null ? (
        <div role="radiogroup" aria-label="Planning" className="mb-6 grid grid-cols-2 gap-1 rounded-lg border border-charcoal/10 bg-parchment p-1 text-sm">
          {(
            [
              ["couple", "Our wedding"],
              ["planner", "Weddings for clients"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={planning === value}
              onClick={() => setPlanning(value)}
              className={`rounded-md px-3 py-2 transition ${planning === value ? "bg-gold/25 text-charcoal" : "text-slate hover:text-charcoal"}`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-3">
        {providers.includes("google") ? (
          <>
            <button type="button" className={BIG.quiet} onClick={() => void withGoogle()} disabled={held}>
              <GoogleMark />
              {leaving ? "Taking you to Google…" : "Continue with Google"}
            </button>
            {/* Google names our sign-in service's address, not Knotwork; a stranger's address there looked like a trap. */}
            <p className="text-xs text-slate">
              Google will say you are continuing to {new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname}. That is Knotwork&rsquo;s sign-in service.
            </p>
          </>
        ) : null}
        {/* After Google: someone new has no passkey yet, and pressing this first only told them it failed. */}
        {passkeys ? (
          <button type="button" className={BIG.quiet} onClick={() => void withPasskey()} disabled={held}>
            <Fingerprint size={18} aria-hidden="true" />
            Sign in with a passkey
          </button>
        ) : null}
      </div>

      {passkeys || providers.length > 0 ? (
        <div className="my-6 flex items-center gap-3 text-xs text-slate" role="separator">
          <span className="h-px flex-1 bg-charcoal/15" />
          or with your email
          <span className="h-px flex-1 bg-charcoal/15" />
        </div>
      ) : null}

      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void sendCode();
        }}
      >
        <label className="block">
          <span className="sr-only">Email</span>
          <input
            type="email"
            // `webauthn` lets the browser offer a saved passkey right here.
            autoComplete="username webauthn"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={BIG_FIELD}
          />
        </label>
        <button type="submit" className={BIG.primary} disabled={held || !email}>
          <Mail size={18} aria-hidden="true" />
          {busy ? "Sending…" : "Email me a code"}
          {!busy ? <ArrowRight size={16} aria-hidden="true" /> : null}
        </button>
        {error ? <Problem>{error}</Problem> : null}
      </form>
    </AuthCard>
  );
}
