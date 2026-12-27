import { useEffect } from "react";
import { browserClient } from "@/lib/accounts/browserClient";
import { reportError } from "@/lib/sentry/report";
import { useCharis } from "./useCharis";

/** A venue is asking: on its own venue screen, or on an account marked a venue's at sign-up. */
export function useVenueAsking(pathname: string): void {
  useEffect(() => {
    let live = true;
    const onItsScreen = pathname === "/your-venue";
    const found = (venue: boolean) => {
      if (!live || useCharis.getState().venue === venue) return;
      useCharis.getState().stop();
      // Never carried across: what a couple typed has names in it, and a venue's questions go as typed.
      useCharis.setState({ venue, turns: [], guide: false });
    };
    const client = browserClient();
    if (onItsScreen || !client) found(onItsScreen);
    else {
      const settling = client.auth
        .getSession()
        .then(({ data }) => found(data.session?.user.user_metadata.venue === true))
        .catch((error) => reportError(error, "asking who Charis is helping"))
        .finally(() => {
          if (useCharis.getState().settling === settling) useCharis.setState({ settling: null });
        });
      useCharis.setState({ settling });
    }
    return () => {
      live = false;
    };
  }, [pathname]);
}
