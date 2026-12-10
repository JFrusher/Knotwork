import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PRIMARY_ACTION, QUIET_ACTION } from "@/components/ui/actions";
import type { Post } from "@/lib/blog/posts";

/**
 * The way from a guide into planning. Most readers land here from a search or an AI answer, read a
 * screen and leave, so the first one sits above the article, not only after it.
 */
export function StartPlanning({ tool, className }: { tool?: Post["tool"]; className: string }) {
  return (
    <div className={`rounded-lg border border-gold/40 bg-gold/10 p-5 ${className}`}>
      <p className="font-medium">Planning your own wedding?</p>
      <p className="mt-1 text-sm text-slate">
        Knotwork is a free wedding planner: guests, seating, the day&apos;s timeline and the rest, all joined up. Free, open
        source, and nothing leaves your browser unless you make an account.
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {tool && (
          <Link href={tool.href} className={PRIMARY_ACTION}>
            {/* A tool's invitation is longer than a phone is wide: let it wrap, the button style alone would not. */}
            <span className="whitespace-normal">
              {tool.invitation} in {tool.name}
            </span>
            <ArrowRight size={15} aria-hidden />
          </Link>
        )}
        <Link href="/setup" className={tool ? QUIET_ACTION : PRIMARY_ACTION}>
          Start planning your wedding {!tool && <ArrowRight size={15} aria-hidden />}
        </Link>
      </div>
    </div>
  );
}
