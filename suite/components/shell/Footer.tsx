import Image from "next/image";
import Link from "next/link";
import { build } from "@/lib/build";
import { FeedbackButton } from "@/components/shell/FeedbackButton";
import { CONTROLLER } from "@/lib/legal";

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

const WHATS_NEW = "https://github.com/JFrusher/Knotwork/blob/main/CHANGELOG.md";

const LINK = "inline-flex min-h-11 items-center sm:min-h-8 underline underline-offset-2 hover:text-charcoal";

/** Room below on a phone, so the Charis button in the corner does not sit on the last links. */
export function Footer({ guest = false, tool = false }: { guest?: boolean; tool?: boolean }) {
  // A guest or supplier came for one thing: whose this is, and what it does with their details.
  if (guest) {
    return (
      <footer className="guest mt-16 border-t border-stone px-4 pt-4 pb-6 text-center text-xs text-slate print:hidden">
        <nav aria-label="Footer" className="flex justify-center gap-5">
          <Link href="/" className={LINK}>Made with Knotwork</Link>
          <Link href="/privacy" className={LINK}>Privacy</Link>
          <Link href="/terms" className={LINK}>Terms</Link>
          {/* The AGPL owes a visitor the source. */}
          <a href="https://github.com/JFrusher/Knotwork" className={LINK}>Source code</a>
        </nav>
      </footer>
    );
  }
  // Inside a tool the site's own pages are noise: they are on the front page.
  if (tool) {
    return (
      <footer className="mt-10 border-t border-stone px-4 pt-3 pb-24 text-center text-xs text-slate sm:pb-3 print:hidden">
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-5">
          <Link href="/blog" className={LINK}>Guides</Link>
          <FeedbackButton />
          <a href={WHATS_NEW} className={LINK}>What&apos;s new</a>
          <Link href="/privacy" className={LINK}>Privacy</Link>
          <Link href="/terms" className={LINK}>Terms</Link>
          <a href="https://github.com/JFrusher/Knotwork" className={LINK}>Source code</a>
          <Version />
        </nav>
      </footer>
    );
  }
  return (
    <footer className="mt-16 border-t border-stone pt-6 pb-24 text-xs text-slate sm:pb-6 print:hidden">
      <div className="mx-auto max-w-5xl px-4">
        <p>
          <Link href="/" className="underline underline-offset-2 hover:text-charcoal">
            Knotwork
          </Link>
          {" "}— free and open source. No account needed.
        </p>
        {/* `min-h-11` is 44px: these are the only controls on the guest page
            besides the search box, and a guest is on a phone at a venue. */}
        <nav aria-label="Footer" className="mt-2 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <div>
            <p className="font-bold text-charcoal">Tools</p>
            <ul>
              <li><Link href="/calculators" className={LINK}>Calculators</Link></li>
              <li><Link href="/seating-chart-maker" className={LINK}>Seating chart maker</Link></li>
              <li><Link href="/seating-plan-templates" className={LINK}>Printable templates</Link></li>
              <li><Link href="/couples" className={LINK}>Couples</Link></li>
              <li><Link href="/planners" className={LINK}>Planners</Link></li>
              <li><Link href="/venues" className={LINK}>Venues</Link></li>
              <li><Link href="/suppliers" className={LINK}>Suppliers</Link></li>
              <li><Link href="/charis" className={LINK}>Charis</Link></li>
              <li><Link href="/connect" className={LINK}>Use with your AI</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-charcoal">Help</p>
            <ul>
              <li><Link href="/blog" className={LINK}>Guides and stories</Link></li>
              <li><Link href="/about" className={LINK}>Who&apos;s behind this</Link></li>
              <li><Link href="/support" className={LINK}>Support</Link></li>
              <li><FeedbackButton /></li>
              <li><a href={WHATS_NEW} className={LINK}>What&apos;s new</a></li>
              <li><a href={tellMe} className={LINK}>Something missing? Tell me.</a></li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-charcoal">Legal and open source</p>
            <ul>
              <li><Link href="/privacy" className={LINK}>Privacy</Link></li>
              <li><Link href="/terms" className={LINK}>Terms</Link></li>
              <li><a href="https://github.com/JFrusher/Knotwork" className={LINK}>Star it on GitHub</a></li>
              <li>
                <a href="https://www.opensourcealternatives.to" className="inline-flex min-h-11 items-center sm:min-h-8">
                  {/* Served from here: the site's CSP takes images from its own origin only. */}
                  <Image src="/badge-osa.svg" alt="As seen on Open Source Alternatives" width={189} height={14} unoptimized />
                </a>
              </li>
            </ul>
          </div>
        </nav>
        <p className="mt-2 text-right">
          <Version />
        </p>
      </div>
    </footer>
  );
}

/** What to quote in a bug report. The commit links to the exact code. */
function Version() {
  return (
    <span className="text-[11px]" title={`Built ${build.builtAt} · ${build.environment}`}>
      v{build.version} ·{" "}
      <a href={`https://github.com/JFrusher/Knotwork/commit/${build.commit}`} className="underline underline-offset-2 hover:text-charcoal">
        {build.commit}
      </a>
    </span>
  );
}
