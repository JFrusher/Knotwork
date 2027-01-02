"use client";

import { send, useCanSend } from "@/lib/share/send";
import { NoSignUp } from "@/components/shell/NoSignUp";
import { useState } from "react";
import { browserClient } from "@/lib/accounts/browserClient";
import { localDay, longDate } from "@/lib/dates";
import { changedSinceConfirmed, supplierUrl, useSupplierLinks } from "@/lib/suppliers/links";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { liveOrigin } from "@/lib/moved";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useDelegationDoc, useStore } from "../../state/store";
import { useConfirm } from "@/components/ui/Confirm";
import { Button, TextArea } from "@/components/ui/fields";
import styles from "./CrewPanel.module.css";

const dayOf = (at: string) => longDate(localDay(new Date(at)));

const EXTRAS = [
  { key: "numbers", label: "Guest numbers and main courses" },
  { key: "diets", label: "Diet counts by table, no names" },
  { key: "room", label: "Room plan, no names" },
  { key: "day", label: "The whole running order" },
];

/** Offered once the wedding has Tables. */
const SETUPS = { key: "setups", label: "Table setups: how each table is laid" };

/**
 * One supplier's link to their own call sheet — their arrival, their people,
 * their jobs, no guest's name, and whatever else is ticked here — with a button
 * on it that tells you they have it. Once made it keeps itself current (`SupplierLinkKeeper`).
 */
export function SupplierLinkField({ teamId, name }: { teamId: string; name: string }) {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const link = useSupplierLinks((s) => s.links?.find((entry) => entry.teamId === teamId));
  const loaded = useSupplierLinks((s) => s.links !== undefined);
  const publish = useSupplierLinks((s) => s.publish);
  const takeDown = useSupplierLinks((s) => s.takeDown);
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const canSend = useCanSend();
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shareWith = useSupplierLinks((s) => s.shareWith);
  const team = useDelegationDoc().teams.find((entry) => entry.id === teamId);
  const shares = team?.shares ?? [];
  const email = team?.email.trim() ?? "";
  const updateTeam = useStore((s) => s.updateTeam);
  const laysTables = useKnotworkStore((s) => !hiddenToolIds(s.doc).has("tables"));

  // No accounts on this deployment, so nowhere for a link to live.
  if (!browserClient()) return null;

  if (weddingId === null) {
    return (
      <NoSignUp className={styles.linkNote} to={`send ${name} a link to their own call sheet`} />
    );
  }
  if (!loaded) return null;

  // The store holds one problem for every supplier; this one shows only its own.
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      setProblem(useSupplierLinks.getState().problem);
    } finally {
      setBusy(false);
    }
  };

  const url = link ? supplierUrl(link, liveOrigin()) : "";

  return (
    <div className={styles.link}>
      <TextArea label="A note for them, shown on their sheet" value={team?.sheetNote ?? ""} onChange={(sheetNote) => updateTeam(teamId, { sheetNote })} maxLength={500} />
      <fieldset className={styles.shares}>
        <legend className={styles.linkNote}>Their link also shows</legend>
        {[...EXTRAS, ...(laysTables ? [SETUPS] : [])].map(({ key, label }) => (
          <label key={key} className={styles.linkNote}>
            <input
              type="checkbox"
              checked={shares.includes(key)}
              onChange={(event) =>
                updateTeam(teamId, { shares: event.target.checked ? [...shares, key] : shares.filter((held) => held !== key) })
              }
            />{" "}
            {label}
          </label>
        ))}
      </fieldset>
      {link === undefined ? (
        <Button onClick={() => void run(() => publish(teamId))} disabled={busy}>
          Make {name} a link
        </Button>
      ) : (
        <>
          <div className={styles.linkRow}>
            <input
              readOnly
              value={url}
              aria-label={`${name}'s link`}
              className={styles.linkUrl}
              onFocus={(event) => event.target.select()}
            />
            {canSend ? <Button onClick={() => void send({ url }).catch((e: Error) => setProblem(e.message))}>Send</Button> : null}
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(url).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p role="status" className={styles.linkNote}>
            {link.confirmedAt === null
              ? "Not confirmed through it yet."
              : changedSinceConfirmed(link)
                ? `Confirmed ${dayOf(link.confirmedAt)} — their sheet has changed since.`
                : `Confirmed ${dayOf(link.confirmedAt)}.`}{" "}
            It updates itself as their jobs change.
          </p>
          {link.sharedEmail !== null || email !== "" ? (
            <label className={styles.linkNote}>
              <input
                type="checkbox"
                checked={link.sharedEmail !== null}
                disabled={busy}
                onChange={(event) => void run(() => shareWith(teamId, event.target.checked ? email : null))}
              />{" "}
              Let them find it by signing in with {link.sharedEmail ?? email}
            </label>
          ) : null}
          {link.sharedEmail !== null ? (
            <p className={styles.linkNote}>Tell them to sign in at {liveOrigin()}/booked with that address. Unticking takes it off their list; only taking the link down stops it opening.</p>
          ) : null}
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() =>
              void confirm({
                title: `Take ${name}'s link down?`,
                body: "Whoever has it sees “This link is not live” instead. Making another gives them a new link.",
                action: "Take it down",
                tone: "danger",
              }).then((yes) => (yes ? run(() => takeDown(teamId)) : undefined))
            }
          >
            Take it down
          </Button>
        </>
      )}
      {problem ? (
        <p role="alert" className={styles.linkProblem}>
          {problem}
        </p>
      ) : null}
    </div>
  );
}
