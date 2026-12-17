import { LiveWedding } from "@/components/shell/LiveWedding";
import { StoreHydrator } from "@/lib/store/StoreHydrator";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { Charis } from "@/components/charis/Charis";
import { charisAvailable } from "@/lib/env";

/**
 * The Binder stands apart from the planning app: no header of tools, nothing
 * to edit — the wedding on a phone, on the day. It loads the wedding as the
 * app does, from this phone first and then from the account when there is
 * signal. Charis is here too, for a question on the day. She needs signal: with
 * none, her question fails with an error, as it does anywhere in the app.
 */
export default function BinderLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StoreHydrator />
      <LiveWedding />
      <ConfirmProvider>
        {children}
        {charisAvailable() ? <Charis /> : null}
      </ConfirmProvider>
    </>
  );
}
