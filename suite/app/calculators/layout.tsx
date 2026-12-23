import { Footer } from "@/components/shell/Footer";
import { HelperLinkKeeper } from "@/components/shell/HelperLinkKeeper";
import { RsvpLinkKeeper } from "@/components/shell/RsvpLinkKeeper";
import { StoreHydrator } from "@/lib/store/StoreHydrator";
import { LiveWedding } from "@/components/shell/LiveWedding";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { Charis } from "@/components/charis/Charis";
import { CalculatorHeader } from "@/components/calculators/CalculatorHeader";
import { charisAvailable } from "@/lib/env";

/**
 * The calculators are the real tools in a lighter frame: the same wedding,
 * loaded and saved in this browser as the app does, so whatever is worked out
 * here is already the start of a wedding. No tool tabs, so a visitor from a
 * search sees the one thing they came for.
 */
export default function CalculatorsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="[--shell-header-h:3.5rem]">
      <StoreHydrator />
      <LiveWedding />
      <HelperLinkKeeper />
      <RsvpLinkKeeper />
      <ConfirmProvider>
        <CalculatorHeader />
        <main id="main">{children}</main>
        <Footer />
        {charisAvailable() ? <Charis /> : null}
      </ConfirmProvider>
    </div>
  );
}
