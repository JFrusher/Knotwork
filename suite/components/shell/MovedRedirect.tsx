"use client";

import { keys } from "idb-keyval";
import { useEffect } from "react";
import { NEW_ORIGIN, OLD_HOSTS } from "@/lib/moved";

// A guest's reply identity, a helper's ticks and the copy kept for no signal. Not
// every key: opening any tool notes which tips it showed, which is no loss.
const HELD_FOR_GUESTS = ["knotwork.rsvp.", "knotwork.helper.", "knotwork.kept:"];

/**
 * Sends an old address on to the same page at the new one, but only from a
 * browser that has nothing saved: storage does not follow a redirect, so a
 * wedding kept only here would be out of reach.
 */
export function MovedRedirect() {
  useEffect(() => {
    if (!OLD_HOSTS.includes(window.location.hostname)) return;
    void keys().then((saved) => {
      const { pathname, search, hash } = window.location;
      const guest = Object.keys(localStorage).some((key) => HELD_FOR_GUESTS.some((prefix) => key.startsWith(prefix)));
      if (saved.length === 0 && !guest) window.location.replace(NEW_ORIGIN + pathname + search + hash);
    });
  }, []);
  return null;
}
