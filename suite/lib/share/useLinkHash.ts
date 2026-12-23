import { useEffect, useState } from "react";

export interface LinkHash {
  /** What unseals the page. It is after the `#`, so it never reaches a server. */
  key: string | null;
  /** A household's own link names it, and a personal one names a guest by their answer key. */
  household: string | null;
  person: string | null;
  /** A section of the website to open on. */
  to: string | null;
}

/** What is after the `#` of a guest's link; null until the page is in a browser. */
export function useLinkHash(): LinkHash | null {
  const [hash, setHash] = useState<LinkHash | null>(null);
  useEffect(() => {
    const read = () => {
      const held = new URLSearchParams(window.location.hash.slice(1));
      setHash({ key: held.get("k"), household: held.get("h"), person: held.get("p"), to: held.get("to") });
    };
    read();
    // The whole link pasted over half of one changes only this part, which does not reload the page.
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return hash;
}
