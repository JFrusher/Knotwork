"use client";

import { useEffect, useState } from "react";
import { callbackUrl } from "@/lib/accounts/callbackUrl";
import { browserClient } from "@/lib/accounts/browserClient";
import { SignInForm } from "@/components/accounts/SignInForm";

type For = "couple" | "planner";

/** The couple's way in, which starts a new couple's wedding and goes on to the welcome. */
export default function LoginPage() {
  const client = browserClient();
  // Where the person was going: an invite, usually, or a planner's weddings.
  const [given, setGiven] = useState<string | null>(null);
  const [planning, setPlanning] = useState<For>("couple");
  const next = given ?? (planning === "planner" ? "/weddings" : null);

  useEffect(() => {
    setGiven(new URLSearchParams(window.location.search).get("next"));
  }, []);

  // The planners page links here: someone already signed in goes straight on. Only to their weddings,
  // as any other way on can start a wedding for someone who has none. Replaced, so Back does not return.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("next") !== "/weddings") return;
    void client?.auth.getUser().then(({ data }) => data.user && window.location.replace(callbackUrl("/weddings")));
  }, [client]);

  const invited = given?.startsWith("/invite/");

  return (
    <SignInForm
      next={next}
      title={invited ? "Join the wedding" : "Welcome"}
      lede={
        invited
          ? "Sign in, or make an account in one step, and you are in."
          : "Sign in, or make an account. It is the same step, and there is no password."
      }
    >
      {given === null ? (
        <div role="radiogroup" aria-label="Planning" className="mb-6 grid grid-cols-2 gap-1 rounded-lg border border-charcoal/10 bg-parchment p-1 text-sm">
          {(
            [
              ["couple", "Our wedding"],
              ["planner", "Weddings for clients"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={planning === value}
              onClick={() => setPlanning(value)}
              className={`rounded-md px-3 py-2 transition ${planning === value ? "bg-gold/25 text-charcoal" : "text-slate hover:text-charcoal"}`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </SignInForm>
  );
}
