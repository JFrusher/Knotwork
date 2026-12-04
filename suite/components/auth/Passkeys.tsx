"use client";

import { useCallback, useEffect, useState } from "react";
import { Fingerprint, Trash2 } from "lucide-react";
import type { PasskeyListItem, SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/controls";
import { EYEBROW } from "@/components/ui/eyebrow";

/** The account's passkeys: add one on this device, or remove one that is gone. */
export function Passkeys({
  auth,
  onNotice,
}: {
  auth: SupabaseClient["auth"];
  onNotice: (text: string, tone: "ok" | "error") => void;
}) {
  const [keys, setKeys] = useState<PasskeyListItem[] | null>(null);
  const [supported, setSupported] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await auth.passkey.list();
    if (error) return onNotice("Your passkeys could not be loaded.", "error");
    setKeys(data);
  }, [auth, onNotice]);

  useEffect(() => {
    setSupported(typeof window.PublicKeyCredential === "function");
    void load();
  }, [load]);

  async function add() {
    const { error } = await auth.registerPasskey();
    if (error) {
      if ((error as { cause?: { name?: string } }).cause?.name !== "NotAllowedError") onNotice(error.message, "error");
      return;
    }
    onNotice("Passkey added. Next time, sign in with it.", "ok");
    await load();
  }

  async function remove(key: PasskeyListItem) {
    const { error } = await auth.passkey.delete({ passkeyId: key.id });
    if (error) return onNotice(error.message, "error");
    await load();
  }

  return (
    <section className="space-y-3 border-t border-charcoal/10 pt-6">
      <h2 className={`text-slate ${EYEBROW}`}>Passkeys</h2>
      <p className="text-sm text-slate">Sign in with your face, fingerprint or screen lock. No email to wait for.</p>
      {keys === null ? (
        <p className="text-sm text-slate">Loading…</p>
      ) : keys.length > 0 ? (
        <ul className="space-y-2">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-charcoal">
                {key.friendly_name ?? "Passkey"}
                <span className="text-slate"> · added {new Date(key.created_at).toLocaleDateString()}</span>
              </span>
              <Button icon={Trash2} tone="danger" onClick={() => void remove(key)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {supported ? (
        <Button icon={Fingerprint} tone="primary" onClick={() => void add()}>
          Add a passkey on this device
        </Button>
      ) : (
        <p className="text-sm text-slate">This browser cannot hold a passkey.</p>
      )}
    </section>
  );
}
