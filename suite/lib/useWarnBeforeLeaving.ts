import { useEffect } from "react";

/** The browser's own "Leave site?" question, while `unsaved` holds. */
export function useWarnBeforeLeaving(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    // An in-app link changes page without unloading, so it is made to unload and be asked about too.
    const unload = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute("download") || link.origin !== window.location.origin) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      window.location.assign(link.href);
    };
    window.addEventListener("beforeunload", ask);
    document.addEventListener("click", unload, true);
    return () => {
      window.removeEventListener("beforeunload", ask);
      document.removeEventListener("click", unload, true);
    };
  }, [unsaved]);
}
