"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, LogOut, Trash2, UserPlus } from "lucide-react";
import { browserClient } from "@/lib/accounts/browserClient";
import { Button } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { removeWeddingFromDevice, unsavedOnDevice } from "@/lib/store/removeFromDevice";
import { forgetLink } from "@/lib/documents/cloudSync";
import { downloadWedding } from "@/lib/data/backup";
import { reportError } from "@/lib/sentry/report";
import { SignInFailed } from "@/components/shell/SignInFailed";
import { WeddingPeople } from "@/components/shell/WeddingPeople";
import { SendFrom } from "@/components/shell/SendFrom";
import { CountdownEmails } from "@/components/settings/CountdownEmails";
import { Passkeys } from "@/components/auth/Passkeys";
import { ConnectedApps } from "@/components/auth/ConnectedApps";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import type { WeddingListing } from "@/lib/accounts/handlers";
import { EYEBROW } from "@/components/ui/eyebrow";

type AccountState = { signedIn: false } | { signedIn: true; me: string; anonymous: boolean; weddings: WeddingListing[] | null };

interface Notice {
  text: string;
  tone: "ok" | "error";
}

/**
 * A failed request doesn't always carry JSON — an unhandled server error comes
 * back as HTML, and `response.json()` on that rejects. Swallowing it here
 * keeps every caller's `await` on the happy path, with `null` standing for
 * "nothing useful came back".
 */
async function readJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

/** Sign-in, who plans the wedding with you, sending from your own email, passkeys and connected apps. */
export function AccountTab() {
  const [state, setState] = useState<AccountState | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const client = browserClient();
  const confirm = useConfirm();
  // The wedding open on this device — the one "who has access" is about.
  const open = useKnotworkStore((s) => s.weddingId);
  const say = useCallback((text: string, tone: "ok" | "error") => setNotice({ text, tone }), []);

  useEffect(() => {
    if (!client) {
      setState({ signedIn: false });
      return;
    }
    client
      .auth.getUser()
      .then(async ({ data }) => {
        if (!data.user) {
          setState({ signedIn: false });
          return;
        }
        const response = await fetch("/api/accounts/weddings");
        const body = await readJson<{ weddings?: WeddingListing[] }>(response);
        setState({ signedIn: true, me: data.user.id, anonymous: data.user.is_anonymous === true, weddings: (response.ok && body?.weddings) || null });
      })
      .catch(() => {
        // Never leave the page on "Loading…" because a request threw.
        setState({ signedIn: false });
        setNotice({ text: "Could not load your account. Please try again.", tone: "error" });
      });
  }, [client]);

  async function createWedding() {
    const response = await fetch("/api/accounts/weddings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: "partner" }),
    });
    const body = await readJson<{ weddingId?: string; error?: string }>(response);
    if (!response.ok) {
      setNotice({ text: body?.error ?? "Could not create a wedding.", tone: "error" });
      return;
    }
    // A full load: sync starts as the app loads, and only now is there a
    // wedding for it to start with. Without it nothing reached the account
    // until the next visit.
    window.location.reload();
  }

  const [signingOut, setSigningOut] = useState(false);

  /** Set once removing was asked for and would destroy something the account does not hold. */
  const [unsaved, setUnsaved] = useState<Awaited<ReturnType<typeof unsavedOnDevice>> | null>(null);
  const [checking, setChecking] = useState(false);

  async function removeIfSaved() {
    setChecking(true);
    try {
      const found = await unsavedOnDevice();
      if (Object.values(found).some(Boolean)) setUnsaved(found);
      else await signOut(true);
    } catch (cause) {
      reportError(cause, "checking what is saved before signing out");
      say("Could not check that everything is saved, so nothing has been removed.", "error");
    } finally {
      setChecking(false);
    }
  }

  function backup() {
    try {
      downloadWedding();
      say("Backup written to your downloads.", "ok");
    } catch (cause) {
      reportError(cause, "backup download");
      say("The backup could not be written.", "error");
    }
  }

  async function signOut(remove: boolean) {
    await client?.auth.signOut();
    // Shared computers exist. Kept, the wedding stays on this device and
    // picks up where it left off at the next sign-in.
    if (remove) await removeWeddingFromDevice();
    window.location.href = "/login";
  }

  async function deleteAccount() {
    const confirmed = await confirm({
      title: "Delete your account?",
      body: "You leave every wedding you are on. Each one stays with anyone else on it; any you are the last one on is deleted. This cannot be undone.",
      action: "Delete my account",
      tone: "danger",
    });
    if (!confirmed) return;
    const response = await fetch("/api/accounts/delete", { method: "POST" });
    const body = await readJson<{ error?: string }>(response);
    if (!response.ok) {
      setNotice({ text: body?.error ?? "Could not delete your account.", tone: "error" });
      return;
    }
    await client?.auth.signOut();
    // The couple's copy here is now this device's own: tied to an account that is gone, no new account would open it.
    const { weddingId } = useKnotworkStore.getState();
    if (state?.signedIn && state.weddings?.some((w) => w.weddingId === weddingId && w.role === "partner")) await forgetLink();
    window.location.href = "/login";
  }

  return (
    <div className="max-w-md">

      {!client ? (
        <p className="mt-6 text-slate">
          Accounts are not set up on this deployment. Everything still works without one.
        </p>
      ) : !state ? (
        <p className="mt-6 text-slate">Loading…</p>
      ) : !state.signedIn ? (
        <div className="mt-6 space-y-4">
          <SignInFailed />
          <p className="text-slate">Sign in to manage your wedding account.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {notice && (
            <p
              className={`rounded border px-3 py-2 text-sm text-charcoal ${
                notice.tone === "ok" ? "border-ok/40 bg-ok-soft" : "border-danger/40 bg-danger-soft"
              }`}
            >
              {notice.text}
            </p>
          )}

          {state.anonymous && client ? <KeepWithEmail auth={client.auth} onNotice={say} /> : null}

          {state.weddings === null ? (
            <p role="alert" className="text-sm text-danger">
              Could not load your account. Reload the page to try again.
            </p>
          ) : state.weddings.length === 0 ? (
            <section className="space-y-3">
              <p className="text-sm text-slate">
                You&rsquo;re not on a wedding yet. If your partner sent you an invite link, open
                that instead — one of the couple is on one wedding at a time, so starting your own
                now means you cannot join theirs.
              </p>
              <Button onClick={() => void createWedding()} icon={UserPlus}>
                Start our wedding
              </Button>
              <p className="text-sm text-slate">
                Planning weddings for clients? <Link href="/weddings" className="underline">Your weddings</Link>
              </p>
            </section>
          ) : (
            <>
              {state.weddings.length > 1 || open === null ? (
                <p className="text-sm text-slate">
                  You are on {state.weddings.length === 1 ? "one wedding" : `${state.weddings.length} weddings`}.{" "}
                  <Link href="/weddings" className="underline">
                    {open === null ? "Open one" : "See them all"}
                  </Link>
                </p>
              ) : null}
              {open !== null ? (
                <>
                  <WeddingPeople weddingId={open} me={state.me} onNotice={say} />
                  <section className="space-y-3 border-t border-charcoal/10 pt-6">
                    <h2 className={`text-slate ${EYEBROW}`}>Your data</h2>
                    <p className="text-sm text-slate">
                      Download the wedding open here as one file — guests, seating, the day, the
                      crew and the stationery. It opens in Knotwork anywhere, including your own
                      copy if you ever run one.
                    </p>
                    <Button
                      onClick={() => window.location.assign(`/api/documents/export?wedding=${encodeURIComponent(open)}`)}
                      icon={Download}
                    >
                      Download this wedding
                    </Button>
                  </section>
                </>
              ) : null}
            </>
          )}

          <SendFrom onNotice={say} />
          <CountdownEmails onNotice={say} />
          {client ? <Passkeys auth={client.auth} onNotice={say} /> : null}
          {client ? <ConnectedApps auth={client.auth} onNotice={say} /> : null}

          <section className="flex flex-wrap gap-2 border-t border-charcoal/10 pt-6">
            {unsaved ? (
              <div className="w-full space-y-3">
                <p role="alert" className="text-sm text-danger">
                  {unsaved.here || unsaved.elsewhere || unsaved.files ? "Some changes haven’t reached your account. Removing now deletes them." : ""}
                  {unsaved.elsewhere ? " Another wedding on this device has changes too: open it from Your weddings first to save them." : ""}
                  {unsaved.copies ? " The wedding copies kept on this device are deleted too." : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {unsaved.here ? (
                    <Button onClick={backup} icon={Download}>
                      Download a backup
                    </Button>
                  ) : null}
                  <Button onClick={() => void signOut(true)} icon={Trash2} tone="danger">
                    Remove anyway
                  </Button>
                  <Button
                    onClick={() => {
                      setUnsaved(null);
                      setSigningOut(false);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : signingOut ? (
              <div className="w-full space-y-3">
                <p className="text-sm text-slate">
                  Keep the wedding on this device, or remove it? On a computer that isn&rsquo;t
                  yours, remove it — what has reached your account stays there.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void signOut(false)} disabled={checking} icon={LogOut}>
                    Sign out and keep it here
                  </Button>
                  <Button onClick={() => void removeIfSaved()} disabled={checking} icon={Trash2} tone="danger">
                    Sign out and remove it
                  </Button>
                  <Button onClick={() => setSigningOut(false)} disabled={checking}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => setSigningOut(true)} icon={LogOut}>
                Sign out
              </Button>
            )}
            <Button onClick={() => void deleteAccount()} tone="danger" icon={Trash2}>
              Delete my account
            </Button>
          </section>
        </div>
      )}
    </div>
  );
}

/** An account made without signing up has no email: adding one keeps the same account, and the wedding with it. */
function KeepWithEmail({ auth, onNotice }: { auth: NonNullable<ReturnType<typeof browserClient>>["auth"]; onNotice: (text: string, tone: "ok" | "error") => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    const { error } = await auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${window.location.origin}/settings?tab=account` });
    setBusy(false);
    if (error) onNotice(`That email could not be added: ${error.message}`, "error");
    else onNotice(`Check ${email.trim()} for a link to confirm it. Until then, only this browser can open your wedding.`, "ok");
  }

  return (
    <section className="space-y-3 rounded border border-gold/50 bg-white p-4">
      <h2 className={`text-slate ${EYEBROW}`}>Keep this wedding</h2>
      <p className="text-sm text-slate">
        Your account has no email, so only this browser can open it. Clear the browser, sign out or change device, and
        the wedding on the server cannot be reached again. Add your email to keep it.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          aria-label="Your email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="min-w-0 flex-1 rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold"
        />
        <Button onClick={() => void add()} disabled={busy || !email.includes("@")}>
          Add my email
        </Button>
      </div>
    </section>
  );
}
