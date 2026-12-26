"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Fingerprint } from "lucide-react";
import { browserClient } from "@/lib/accounts/browserClient";
import { sameOriginPath } from "@/lib/accounts/sameOriginPath";
import { clearHandover, handedOver } from "@/lib/accounts/enquiryHandover";
import { eventChange } from "@/lib/model/useSuite";
import { confirmSaved, useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { AuthCard, BIG, BIG_FIELD, Problem } from "@/components/auth/AuthCard";
import { StartFrom, useStartFrom } from "@/components/library/StartFrom";

/** "Not now" on this device: asked once, not at every sign-in. */
const PASSKEY_LATER = "knotwork.passkey.later";

type Step = "checking" | "names" | "passkey";

/**
 * The one stop after signing in. A new couple gives their names and date;
 * anyone without a passkey is offered one; then on to where they were going.
 * Anyone with nothing to answer passes straight through.
 */
export default function WelcomePage() {
  const status = useKnotworkStore((s) => s.status);
  const [step, setStep] = useState<Step>("checking");
  const [next, setNext] = useState("/");
  const [client, setClient] = useState(false);

  useEffect(() => {
    if (status === "idle" || status === "loading") return;
    const params = new URLSearchParams(window.location.search);
    // Anyone can link here, so `next` is checked again: never off this site.
    const going = sameOriginPath(params.get("next"), window.location.origin);
    setNext(going);
    setClient(params.get("client") === "1");
    const [a, b] = useKnotworkStore.getState().doc.event.partners;
    // A device whose stored wedding could not be read is never written to.
    if (status === "ready" && params.get("new") === "1" && !a && !b) setStep("names");
    else void passkeyOrOn(going, setStep);
  }, [status]);

  if (step === "names") return <Names client={client} onDone={() => void passkeyOrOn(next, setStep)} />;
  if (step === "passkey") return <Passkey onDone={() => window.location.replace(next)} />;
  return <div className="mx-auto mt-24 h-40 max-w-md animate-pulse rounded-2xl bg-stone" />;
}

/** Storage can be blocked; then the choice was never kept, and the passkey is offered again. */
function laterChosen(): boolean {
  try {
    return Boolean(localStorage.getItem(PASSKEY_LATER));
  } catch {
    return false;
  }
}

async function passkeyOrOn(next: string, setStep: (step: Step) => void) {
  const client = browserClient();
  // Someone on their way to join their partner is not stopped for a passkey; the next sign-in offers it.
  if (client && !next.startsWith("/invite/") && typeof window.PublicKeyCredential === "function" && !laterChosen()) {
    const { data } = await client.auth.passkey.list();
    if (data && data.length === 0) return setStep("passkey");
  }
  window.location.replace(next);
}

/** The couple speak for themselves; a planner starting a client's wedding speaks about them. */
const WORDS = {
  couple: {
    eyebrow: "You are in",
    lede: "Every side of the family and every group shot is named after you. Both can change later.",
    one: "One of you",
    go: "Into our wedding",
  },
  client: {
    eyebrow: "New client",
    lede: "Every side of the family and every group shot is named after the couple. Both can change later.",
    one: "One of the couple",
    go: "Open their wedding",
  },
};

function Names({ client, onDone }: { client: boolean; onDone: () => void }) {
  const words = WORDS[client ? "client" : "couple"];
  const [handed] = useState(() => (client ? handedOver() : null));
  const [a, setA] = useState(handed?.partners[0] ?? "");
  const [b, setB] = useState(handed?.partners[1] ?? "");
  const [date, setDate] = useState(() => useKnotworkStore.getState().doc.event.date || (handed?.date ?? ""));

  const startFrom = useStartFrom(client);
  const [unsaved, setUnsaved] = useState<string | null>(null);
  // Names typed before the account's copy arrives look like a second wedding held by this device.
  const syncing = useKnotworkStore((s) => s.cloudStatus === "syncing");

  async function save() {
    const { doc, setSlices } = useKnotworkStore.getState();
    setSlices(eventChange(doc, { partners: [a.trim(), b.trim()], date }), { label: "naming the wedding" });
    // After the date, which a kept checklist counts back from.
    if (!(await startFrom.apply())) return;
    // Leaving this page reloads it, which drops a save still being written.
    try {
      await confirmSaved();
    } catch {
      setUnsaved("The wedding could not be saved on this device. Free some space, or allow this site to store data, and try again.");
      return;
    }
    clearHandover();
    onDone();
  }

  return (
    <AuthCard eyebrow={words.eyebrow} title="Two quick things" lede={words.lede}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-sm text-slate">{words.one}</span>
            <input autoFocus required={client} autoComplete="given-name" value={a} onChange={(e) => setA(e.target.value)} placeholder="Alex" className={BIG_FIELD} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate">The other</span>
            <input autoComplete="off" value={b} onChange={(e) => setB(e.target.value)} placeholder="Sam" className={BIG_FIELD} />
          </label>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm text-slate">The date, if you have one</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={BIG_FIELD} />
        </label>
        {client ? <StartFrom {...startFrom} /> : null}
        {unsaved ? <Problem>{unsaved}</Problem> : null}
        <button type="submit" disabled={syncing || startFrom.busy} className={BIG.primary}>
          {words.go}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
        {/* Skipping a client's wedding would leave it, and the planner, with no names to find it by. */}
        {client ? null : (
          <button type="button" onClick={onDone} className="w-full text-sm text-slate underline hover:text-charcoal">
            Skip for now
          </button>
        )}
      </form>
    </AuthCard>
  );
}

function Passkey({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function add() {
    const client = browserClient();
    if (!client) throw new Error("Passkeys need accounts, and this deployment has none.");
    setProblem(null);
    setBusy(true);
    const { error } = await client.auth.registerPasskey();
    setBusy(false);
    if (!error) return onDone();
    const cause = (error as { cause?: { name?: string } }).cause;
    if (cause?.name === "NotAllowedError") return;
    setProblem(error.message);
  }

  return (
    <AuthCard
      eyebrow="Next time, one tap"
      title="Add a passkey?"
      lede="Sign in with your face, fingerprint or screen lock instead of waiting for an email. It stays on your device; we never see it."
    >
      <div className="space-y-3">
        <button type="button" className={BIG.primary} onClick={() => void add()} disabled={busy}>
          <Fingerprint size={18} aria-hidden="true" />
          {busy ? "Waiting for your device…" : "Add a passkey"}
        </button>
        <button
          type="button"
          className={BIG.quiet}
          disabled={busy}
          onClick={() => {
            try {
              localStorage.setItem(PASSKEY_LATER, "1");
            } catch {
              // Blocked storage: the choice is not kept, but "Not now" still means not now.
            }
            onDone();
          }}
        >
          Not now
        </button>
        {problem ? <Problem>{problem}</Problem> : null}
        <p className="text-center text-xs text-slate">You can add or remove passkeys any time in your account.</p>
      </div>
    </AuthCard>
  );
}
