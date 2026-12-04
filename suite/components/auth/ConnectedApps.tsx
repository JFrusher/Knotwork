"use client";

import { useCallback, useEffect, useState } from "react";
import type { OAuthGrant, SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/controls";
import { EYEBROW } from "@/components/ui/eyebrow";

/** Apps allowed to use this account, such as Claude, each with a way to take it back. Hidden while there are none. */
export function ConnectedApps({
  auth,
  onNotice,
}: {
  auth: SupabaseClient["auth"];
  onNotice: (text: string, tone: "ok" | "error") => void;
}) {
  const [grants, setGrants] = useState<OAuthGrant[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await auth.oauth.listGrants();
    if (error) return onNotice("Your connected apps could not be loaded.", "error");
    setGrants(data);
  }, [auth, onNotice]);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(grant: OAuthGrant) {
    const { error } = await auth.oauth.revokeGrant({ clientId: grant.client.id });
    if (error) return onNotice(error.message, "error");
    onNotice(`${grant.client.name} can no longer use your Knotwork.`, "ok");
    await load();
  }

  if (grants.length === 0) return null;
  return (
    <section className="space-y-3 border-t border-charcoal/10 pt-6">
      <h2 className={`text-slate ${EYEBROW}`}>Connected apps</h2>
      <ul className="space-y-2">
        {grants.map((grant) => (
          <li key={grant.client.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-charcoal">
              {grant.client.name}
              <span className="text-slate"> · allowed {new Date(grant.granted_at).toLocaleDateString()}</span>
            </span>
            <Button onClick={() => void revoke(grant)}>Disconnect</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
