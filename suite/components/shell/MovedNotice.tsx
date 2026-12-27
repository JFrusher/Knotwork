"use client";

import { ArrowRight, Download } from "lucide-react";
import { useSyncExternalStore } from "react";
import { downloadWedding } from "@/lib/data/backup";
import { NEW_ORIGIN, OLD_HOSTS } from "@/lib/moved";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

const never = () => () => {};

const ACTION = "inline-flex min-h-11 items-center gap-2 rounded border border-gold px-4 py-2 font-medium transition hover:bg-gold/25 disabled:opacity-50";

/**
 * On an old address, for a browser that still holds something (`MovedRedirect`
 * has sent the rest on): say where the site went, and the two steps across.
 */
export function MovedNotice() {
  const old = useSyncExternalStore(never, () => OLD_HOSTS.includes(window.location.hostname), () => false);
  const status = useKnotworkStore((s) => s.status);
  if (!old) return null;

  return (
    <section aria-label="Knotwork has moved" className="mx-4 my-4 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 text-sm text-charcoal">
      <p className="font-semibold">Knotwork has moved to knotwork.frusher.co.uk.</p>
      <p className="mt-1">
        With an account, sign in there and your wedding is waiting; add your passkey again. Without one, save your
        wedding here, then choose Restore from file there. Uploaded pictures and fonts are not in the file, so add
        those again.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={downloadWedding} disabled={status !== "ready"} className={ACTION}>
          <Download size={15} aria-hidden /> Save my wedding file
        </button>
        <a href={`${NEW_ORIGIN}/settings?tab=account`} className={`${ACTION} bg-gold/15`}>
          Go to the new address <ArrowRight size={15} aria-hidden />
        </a>
      </div>
    </section>
  );
}
