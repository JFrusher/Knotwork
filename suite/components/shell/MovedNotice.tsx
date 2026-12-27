"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

/** The addresses the site was served from before knotwork.frusher.co.uk. */
const OLD_HOSTS = ["knotwork-suite.vercel.app", "trousseau-suite.vercel.app"];

const never = () => () => {};

/**
 * On an old address, say where the site went. A browser keeps storage per
 * address, so someone without an account has to carry their wedding across.
 */
export function MovedNotice() {
  const old = useSyncExternalStore(never, () => OLD_HOSTS.includes(window.location.hostname), () => false);
  if (!old) return null;

  return (
    <section aria-label="Knotwork has moved" className="mx-4 my-4 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 text-sm text-charcoal">
      <p>
        <strong>Knotwork has moved to </strong>
        <a href="https://knotwork.frusher.co.uk" className="font-semibold underline">knotwork.frusher.co.uk</a>.
      </p>
      <p className="mt-1">
        With an account, sign in there and your wedding is waiting; add your passkey again. Without one, press Export
        backup in <Link href="/settings?tab=account" className="underline">Settings</Link>, then Restore from file at
        the new address. Uploaded pictures and fonts are not in the file, so add those again.
      </p>
    </section>
  );
}
