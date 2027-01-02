"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore as useDelegation } from "@/apps/delegation/state/store";
import { NoSignUp } from "@/components/shell/NoSignUp";
import { Button, Check, TextField } from "@/components/ui/controls";
import { readCrew } from "@/lib/model/slices";
import { eventChange } from "@/lib/model/useSuite";
import { reportError } from "@/lib/sentry/report";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { useVenuePage } from "./useVenuePage";

/** What a venue can be given beyond the names and date. All start unticked: the Privacy Policy says extras are off at first. */
const SHARES = [
  { key: "numbers", label: "How many are coming, and each main course" },
  { key: "room", label: "Your table plan, without any names" },
  { key: "diets", label: "How many of each diet at each table" },
];

/** Offered once the wedding has Tables. */
const SETUPS = { key: "setups", label: "How each table is laid" };

/** A couple putting their wedding on a venue's bookings, with no link to send. */
export function ConnectVenue({ token }: { token: string }) {
  const { page, problem } = useVenuePage(token);
  const weddingId = useKnotworkStore((state) => state.weddingId);
  const waiting = useKnotworkStore((state) => state.status !== "ready" || (state.weddingId === null && (state.cloudStatus === "syncing" || state.cloudStatus === "choosing")));
  // The account did not answer: they may well be signed in, and this device's copy may be old, so nothing is offered or published.
  const unreachable = useKnotworkStore((state) => state.cloudUnstarted);
  const doc = useKnotworkStore((state) => state.doc);
  const event = doc.event;
  // A card of its own, never one found by name: a venue chooses its name, and must not be handed another supplier's sheet.
  const id = `venue-${token}`;
  const card = readCrew(doc).teams.find((team) => team.id === id);
  // Null until they touch a box: until then, what the venue's card already shows.
  const [chosen, setTicked] = useState<string[] | null>(null);
  const laysTables = useKnotworkStore((state) => !hiddenToolIds(state.doc).has("tables"));
  const offered = laysTables ? [...SHARES, SETUPS] : SHARES;
  const ticked = chosen ?? offered.filter((share) => card?.shares?.includes(share.key)).map((share) => share.key);
  // Null until they choose: ticked for them only where it would replace nothing.
  const [useName, setUseName] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [one, setOne] = useState("");
  const [two, setTwo] = useState("");
  const [date, setDate] = useState("");

  if (!page) return <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</p>;

  const venueName = useName ?? !event.venueName;
  const unnamed = !event.coupleNames;

  const run = async () => {
    if (unnamed && (!one.trim() || !two.trim())) throw new Error("Fill in both names first.");
    const state = useKnotworkStore.getState();
    // Mid-sync, what this device holds may not yet be merged with the account's copy.
    if (state.cloudStatus === "syncing") throw new Error("Your wedding is still syncing. Press Connect again in a moment.");
    const patch = {
      ...(unnamed ? { partners: [one.trim(), two.trim()] as [string, string], ...(date ? { date } : {}) } : {}),
      ...(venueName ? { venueName: page.name } : {}),
    };
    if (Object.keys(patch).length > 0) state.setSlices(eventChange(state.doc, patch), { label: "connecting your venue" });

    await useSupplierLinks.getState().load(weddingId!);
    if (useSupplierLinks.getState().problem) throw new Error(useSupplierLinks.getState().problem!);
    const held = readCrew(useKnotworkStore.getState().doc).teams.find((team) => team.id === id);
    // No box touched: what the card says now stands, which a partner may have changed while the links loaded.
    const shares = held && chosen === null ? (held.shares ?? []) : [...(held?.shares ?? []).filter((share) => !offered.some((s) => s.key === share)), ...ticked];
    if (held) useDelegation.getState().updateTeam(id, { shares });
    else useDelegation.getState().addTeam({ id, name: page.name, shares });
    await useSupplierLinks.getState().publish(id);
    const link = useSupplierLinks.getState().links?.find((entry) => entry.teamId === id);
    if (useSupplierLinks.getState().problem || !link) throw new Error(useSupplierLinks.getState().problem ?? "Your sheet could not be published.");

    const response = await fetch(`/api/venues/${token}/connect`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: link.token, key: link.key, fingerprint: link.fingerprint }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "That did not connect. Try again in a moment.");
    }
  };

  const connect = async () => {
    setBusy(true);
    setFailure(null);
    try {
      await run();
      setDone(true);
    } catch (cause) {
      reportError(cause, "connecting a venue");
      setFailure(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1 className="font-display text-3xl text-charcoal">Connect with {page.name}</h1>
      <p className="mt-2 text-charcoal">{page.name} sees your names, date and venue, what you tick here, and anything you later put on its card in Delegation. It stays up to date until you stop sharing.</p>
      {done ? (
        <p role="status" className="mt-4 text-charcoal">
          Connected. To stop sharing, take down {page.name}’s link on its card in{" "}
          <Link href="/delegation" className="underline">
            Delegation
          </Link>
          .
        </p>
      ) : waiting ? (
        <p className="mt-4 text-slate">Opening your wedding…</p>
      ) : unreachable ? (
        <p role="alert" className="mt-4 text-slate">
          Your wedding could not be opened just now. Check your connection, then reload this page.
        </p>
      ) : weddingId === null ? (
        <NoSignUp to="connect" next={`/venue/${token}/connect`} className="mt-4 text-charcoal" />
      ) : (
        <div className="mt-4 space-y-4">
          {unnamed ? (
            <>
              <TextField label="Your name" value={one} onChange={setOne} />
              <TextField label="Your partner’s name" value={two} onChange={setTwo} />
              <TextField label="Wedding date" type="date" value={date} onChange={setDate} />
            </>
          ) : null}
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="text-charcoal">They also see</legend>
            {offered.map((share) => (
              <Check
                key={share.key}
                label={share.label}
                checked={ticked.includes(share.key)}
                onChange={(on) => setTicked(on ? [...ticked, share.key] : ticked.filter((key) => key !== share.key))}
              />
            ))}
          </fieldset>
          {event.venueName !== page.name ? (
            <Check
              label={event.venueName ? `Change your venue from “${event.venueName}” to “${page.name}”` : `Use “${page.name}” as your venue name`}
              checked={venueName}
              onChange={setUseName}
            />
          ) : null}
          {failure ? (
            <p role="alert" className="text-sm text-danger">
              {failure}
            </p>
          ) : null}
          <Button tone="primary" disabled={busy} onClick={() => void connect()}>
            {busy ? "Connecting…" : "Connect"}
          </Button>
        </div>
      )}
    </div>
  );
}
