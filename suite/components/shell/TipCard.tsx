"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { withTool } from "@/lib/model/toolbox";
import { TOOLBOX_HREF, TOOLS } from "@/lib/tools";
import type { Spotlight } from "@/lib/spotlight/spotlight";
import { useTip } from "@/lib/tips/useTip";
import { useAllow } from "@/lib/assistant/useAllow";

const BUTTON = "inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25";
const QUIET = "min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal";

/** The day's one tip or spotlight, said by Charis where she opens: one voice, not a card on the page as well. */
export function TipCard({ onGo }: { onGo: () => void }) {
  const { offered, mute } = useTip();
  const setSlice = useKnotworkStore((s) => s.setSlice);
  const { level } = useAllow();

  if (!offered) return null;
  if (offered.kind === "spotlight") return <SpotlightView spotlight={offered.spotlight} onNotInterested={mute} onGo={onGo} />;

  const { tip } = offered;
  const tool = TOOLS.find((t) => t.id === tip.tool)!;
  const add = () => setSlice("tools", withTool(useKnotworkStore.getState().raw, tool.id, true), { label: `adding ${tool.name}` });
  return (
    <section aria-label={`Tip: ${tip.title}`} className="mt-4 flex flex-col gap-3 rounded-2xl border border-gold/50 bg-gold/10 px-4 py-3.5">
      <div className="text-sm text-charcoal">
        <p className="font-medium">{tip.title}</p>
        <p className="mt-0.5 text-slate">{tip.body}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {/* At Chat only she never offers to change anything. */}
        {level === "chat" ? null : (
          <button type="button" onClick={add} className={BUTTON}>
            Add {tool.name}
          </button>
        )}
        <Link href={TOOLBOX_HREF} onClick={onGo} className={QUIET}>
          What is it?
        </Link>
        <button type="button" onClick={mute} className={QUIET}>
          Not for me
        </button>
      </div>
    </section>
  );
}

/** The clip plays on its own, silent and looping; for someone who asked for less motion it is a still with controls. */
function SpotlightView({ spotlight, onNotInterested, onGo }: { spotlight: Spotlight; onNotInterested: () => void; onGo: () => void }) {
  const [still, setStill] = useState(false);
  useEffect(() => setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return (
    <section aria-label={`Spotlight: ${spotlight.title}`} className="mt-4 flex flex-col gap-3 rounded-2xl border border-gold/50 bg-gold/10 p-4">
      <video
        key={String(still)}
        className="aspect-[16/10] w-full shrink-0 rounded bg-charcoal/10 object-cover"
        src={`/spotlight/${spotlight.clip}.mp4`}
        poster={`/spotlight/${spotlight.clip}.webp`}
        muted
        loop
        playsInline
        preload="none"
        autoPlay={!still}
        controls={still}
        aria-label={spotlight.title}
      />
      <div className="text-sm text-charcoal">
        <p className="text-xs tracking-widest text-slate uppercase">Did you know</p>
        <p className="mt-1 text-lg font-medium">{spotlight.title}</p>
        <p className="mt-1 text-slate">{spotlight.body}</p>
        <div className="mt-3 flex items-center gap-3">
          {spotlight.href && (
            <Link href={spotlight.href} onClick={onGo} className={BUTTON}>
              Try it
            </Link>
          )}
          <button type="button" onClick={onNotInterested} className={QUIET}>
            Not interested
          </button>
        </div>
      </div>
    </section>
  );
}
