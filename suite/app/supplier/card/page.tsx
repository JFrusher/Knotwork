import type { Metadata } from "next";
import { Footer } from "@/components/shell/Footer";
import { SignInFailed } from "@/components/shell/SignInFailed";
import { CardEditor } from "@/components/suppliers/CardEditor";
import { ConfirmProvider } from "@/components/ui/Confirm";

export const metadata: Metadata = { title: "Your supplier card", robots: { index: false, follow: false } };

export default function SupplierCardEditorRoute() {
  return (
    <>
      <main className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
        <SignInFailed />
        <h1 className="mb-2 font-display text-3xl text-charcoal">Your supplier card</h1>
        <p className="mb-6 text-slate">
          Your details and what you need on the day, on one link. A couple adds it to their wedding in one tap. Free. Anyone with the link can read it.
        </p>
        <ConfirmProvider>
          <CardEditor />
        </ConfirmProvider>
      </main>
      <Footer guest />
    </>
  );
}
