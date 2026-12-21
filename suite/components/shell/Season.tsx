"use client";

import { useEffect } from "react";
import { seasonOn } from "@/lib/season";

/** Marks the page with the season, read on this device each visit, so a theme turns itself on and off with no redeploy. */
export function Season() {
  useEffect(() => {
    const season = seasonOn(new Date());
    if (season) document.documentElement.dataset.season = season;
  }, []);
  return null;
}
