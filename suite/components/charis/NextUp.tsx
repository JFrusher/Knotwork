"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { nextSteps } from "@/lib/model/nextSteps";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ON_A_LAPTOP, useDoableHere } from "@/components/shell/Overview";

/** One button, one step: the first of what is left, worked out here with nothing sent. */
export function NextUp({ onGo }: { onGo: () => void }) {
  const doc = useKnotworkStore((s) => s.doc);
  const raw = useKnotworkStore((s) => s.raw);
  const [asked, setAsked] = useState(false);

  const step = asked ? nextSteps(doc, raw).all[0] : undefined;
  const doable = useDoableHere({ href: step?.href ?? "" });

  if (!asked) {
    return (
      <button type="button" onClick={() => setAsked(true)} className="mt-4 min-h-11 rounded-full bg-charcoal px-5 text-sm text-parchment transition hover:bg-charcoal/90">
        What’s next?
      </button>
    );
  }
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl border border-gold/40 bg-white/75 p-3.5 text-sm text-charcoal">
      {step ? (
        <>
          <p>{step.message}</p>
          {doable ? (
            <Link href={step.href} onClick={onGo} className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-full border border-charcoal/15 px-4">
              {step.action}
              <ArrowRight size={14} aria-hidden />
            </Link>
          ) : (
            <p className="mt-2 text-slate">{ON_A_LAPTOP}</p>
          )}
        </>
      ) : (
        <p>Nothing is waiting on you. Enjoy it.</p>
      )}
    </motion.div>
  );
}
