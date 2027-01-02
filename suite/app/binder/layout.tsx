import { SupplierLinkKeeper } from "@/components/shell/SupplierLinkKeeper";
import { SiteLinkKeeper } from "@/components/shell/SiteLinkKeeper";
import { HelperLinkKeeper } from "@/components/shell/HelperLinkKeeper";
import { LiveWedding } from "@/components/shell/LiveWedding";
import { StoreHydrator } from "@/lib/store/StoreHydrator";
import { VisitCounter } from "@/components/shell/VisitCounter";
import { BinderCharis } from "@/components/binder/BinderCharis";
import { charisAvailable } from "@/lib/env";

/**
 * The Binder stands apart from the planning app: no header of tools, nothing
 * to edit — the wedding on a phone, on the day. It loads the wedding as the
 * app does, from this phone first and then from the account when there is
 * signal. Charis is here too, but her own Binder version: a bar to ask the day
 * a question, not the planner's panel. She needs signal and says so without it.
 */
export default function BinderLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StoreHydrator />
      <VisitCounter />
      <LiveWedding />
      {/* What helpers have ticked, so she knows which group photos are taken. */}
      <HelperLinkKeeper />
      {/* Running late changes what suppliers and guests are sent. */}
      <SupplierLinkKeeper />
      <SiteLinkKeeper />
      {children}
      {charisAvailable() ? <BinderCharis /> : null}
    </>
  );
}
