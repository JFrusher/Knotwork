import type { Metadata } from "next";
import { BusinessHeader } from "@/components/business/BusinessHeader";
import { FeedbackPrompt } from "@/components/shell/FeedbackPrompt";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { businessKinds } from "@/lib/business/access";

export const metadata: Metadata = { title: "Business", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * The side of the site for venues, suppliers and planners. Outside the `(app)`
 * group, so no couple's wedding is ever loaded here.
 */
export default async function BusinessLayout({ children }: { children: React.ReactNode }) {
  await businessKinds();
  return (
    <div className="[--shell-header-h:3.5rem]">
      <a href="#main" className="sr-only z-50 rounded bg-parchment px-3 py-2 text-sm text-charcoal focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <BusinessHeader />
      <ConfirmProvider>
        <main id="main">{children}</main>
      </ConfirmProvider>
      {/* The sign-in form asks for it after repeated or slow failures. */}
      <FeedbackPrompt />
    </div>
  );
}
