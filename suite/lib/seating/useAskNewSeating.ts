import { useEffect } from "react";
import { useSwitch } from "@/lib/useSwitch";
import { useNewSeating } from "./useNewSeating";

/** Keeps the seating switch's answer where Charis reads it. Mounted once, by Charis. */
export function useAskNewSeating(): void {
  const on = useSwitch("seating");
  useEffect(() => {
    useNewSeating.setState({ on });
  }, [on]);
}
