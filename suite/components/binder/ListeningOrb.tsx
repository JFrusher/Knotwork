"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CharisMark } from "@/components/charis/CharisMark";

/** Speech is quiet next to what the eye needs to see move: boost the voice level before it drives the mark. */
const BOOST = 1.8;

/** Over the middle of the Binder while the mic is open: her mark, large, swelling and stepping its seats out with the voice, and the words as they come. */
export function ListeningOrb({ listening, level, transcript }: { listening: boolean; level: number; transcript: string }) {
  const loud = Math.min(1, level * BOOST);
  return (
    <AnimatePresence>
      {listening ? (
        <motion.div
          key="orb"
          data-testid="listening-orb"
          aria-hidden
          className="pointer-events-none fixed inset-0 z-10 grid place-items-center bg-charcoal/30 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.4 } }}
        >
          <div className="flex max-w-xs -translate-y-8 flex-col items-center gap-8">
            <motion.div
              animate={{ scale: 1 + loud * 0.35 }}
              transition={{ type: "spring", stiffness: 220, damping: 14 }}
              style={{ filter: `drop-shadow(0 0 ${12 + loud * 36}px rgba(212, 175, 55, ${0.35 + loud * 0.5}))` }}
            >
              <CharisMark tile state="listening" size={176} level={loud} />
            </motion.div>
            <p className="min-h-12 text-center text-lg leading-snug text-parchment">{transcript || "Listening…"}</p>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
