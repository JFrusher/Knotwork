import Image from "next/image";
import Link from "next/link";
import { build } from "@/lib/build";
import { FeedbackButton } from "@/components/shell/FeedbackButton";
import { CONTROLLER, PRIVACY } from "@/lib/legal";

/**
 * The footer, on every page of the application and on the guest page.
 *
 * Quiet on purpose — these are tools people work in for hours, and a footer
 * competing with the canvas would be worse than none. But the links have to be
 * reachable from somewhere on every page, and a guest looking at their own name
 * is exactly the person entitled to find the privacy policy.
 */
// Email, because couples don't have GitHub accounts. A subject and nothing
// else: nothing from the wedding is sent unless they choose to write it.
const tellMe = `mailto:${CONTROLLER.email}?subject=${encodeURIComponent("Something missing from Knotwork")}`;

/** Room below on a phone, so the Charis button in the corner does not sit on the last links. */
export function Footer() {
  return (
    <footer className="mt-16 border-t border-stone px-4 pt-6 pb-24 text-xs text-slate sm:pb-6 print:hidden">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2">
        <span>
          <Link href="/" className="underline underline-offset-2 hover:text-charcoal">
            Knotwork
          </Link>
          {" "}— free and open source. No account needed.
        </span>
        {/* `min-h-11` is 44px: these are the only controls on the guest page
            besides the search box, and a guest is on a phone at a venue. */}
        <nav className="flex flex-wrap gap-2">
          <Link
            href="/blog"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Guides and stories
          </Link>
          <Link
            href="/calculators"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Calculators
          </Link>
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Terms
          </Link>
          <Link
            href="/charis"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Charis
          </Link>
          <Link
            href="/connect"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Use with your AI
          </Link>
          <Link
            href="/planners"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Planners
          </Link>
          <Link
            href="/support"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Support
          </Link>
          <FeedbackButton />
          <a
            href={tellMe}
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Something missing? Tell me.
          </a>
          <a
            href="https://github.com/JFrusher/Knotwork"
            className="inline-flex min-h-11 items-center px-2 underline underline-offset-2 hover:text-charcoal"
          >
            Star it on GitHub
          </a>
          <a href="https://www.opensourcealternatives.to" className="inline-flex min-h-11 items-center px-2">
            {/* Served from here: the site's CSP takes images from its own origin only. */}
            <Image src="/badge-osa.svg" alt="As seen on Open Source Alternatives" width={189} height={14} unoptimized />
          </a>
        </nav>
        {/* What to quote in a bug report. The commit links to the exact code. */}
        <span className="ms-auto" title={`Built ${build.builtAt} · ${build.environment}`}>
          v{build.version} ·{" "}
          <a
            href={`https://github.com/JFrusher/Knotwork/commit/${build.commit}`}
            className="underline underline-offset-2 hover:text-charcoal"
          >
            {build.commit}
          </a>
        </span>
        <span>
          Updated{" "}
          <time dateTime={PRIVACY.updated}>
            {new Date(PRIVACY.updated).toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
            })}
          </time>
        </span>
      </div>
    </footer>
  );
}
