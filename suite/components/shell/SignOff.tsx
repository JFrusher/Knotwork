"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useConfirm } from "@/components/ui/Confirm";
import { Button } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import { reportError } from "@/lib/sentry/report";
import { HAS_PLAN, ITEMS, readSignoffs, sendSignoff, SIGNED_OFF, statusOf, type Item, type Signoff, type Signoffs, type Status } from "@/lib/signoff/signoff";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

const day = (at: string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

function says(status: Status, signoff: Signoff | undefined): string {
  if (status === "not asked") return "Not asked yet";
  if (status === "waiting") return `Asked ${day(signoff!.askedAt)}`;
  const who = signoff!.approvedBy ?? "one of the couple";
  return status === "approved" ? `Approved by ${who} · ${day(signoff!.approvedAt!)}` : `Changed since ${who} approved it`;
}

/** On a planned wedding's front page: the planner asks for a yes, the couple give it, and a later change shows. */
export function SignOff() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const doc = useKnotworkStore((s) => s.doc);
  const [read, setRead] = useState<{ wedding: string; signoffs: Signoffs } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  const load = useCallback(async (wedding: string) => {
    const client = browserClient();
    if (!client || !(await client.auth.getUser()).data.user) return;
    setRead({ wedding, signoffs: await readSignoffs(wedding) });
  }, []);

  useEffect(() => {
    if (weddingId) load(weddingId).catch((cause: unknown) => reportError(cause, "reading the couple's sign-off"));
  }, [weddingId, load]);

  if (!weddingId || read?.wedding !== weddingId || !read.signoffs.planned) return null;
  const couple = read.signoffs.role === "partner";
  const rows = (Object.keys(ITEMS) as Item[])
    .map((item) => {
      const signoff = read.signoffs.signoffs.find((one) => one.item === item);
      return { item, signoff, status: statusOf(signoff, doc) };
    })
    // The couple see only what they have been asked about.
    .filter((row) => !couple || row.status !== "not asked");
  if (rows.length === 0) return null;

  async function send(item: Item) {
    // One tap on a phone would otherwise be their yes, with no way to take it back.
    const yes =
      !couple ||
      (await confirm({
        title: `Approve the ${ITEMS[item].title.toLowerCase()}?`,
        body: "Your planner sees your yes, and it cannot be taken back. If it changes later, it shows as changed.",
        action: "Approve",
      }));
    if (!yes) return;
    setBusy(true);
    setProblem(null);
    try {
      await sendSignoff(weddingId!, item, couple ? SIGNED_OFF[item](doc) : undefined);
      await load(weddingId!);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="sign-off" className="mt-6 rounded-lg border border-charcoal/10 bg-stone/50 px-4 py-4">
      <h2 id="sign-off" className="font-display text-xl text-charcoal">
        Sign-off
      </h2>
      <ul className="mt-2 divide-y divide-charcoal/10">
        {rows.map(({ item, signoff, status }) => (
          <li key={item} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <Link href={ITEMS[item].href} className="text-sm font-medium text-charcoal underline">
                {ITEMS[item].title}
              </Link>
              <p className="text-xs text-slate">{says(status, signoff)}</p>
            </div>
            {status !== "approved" && !HAS_PLAN[item](doc) ? (
              <p className="text-xs text-slate">Nothing in it yet</p>
            ) : status !== "approved" && (couple || status !== "waiting") ? (
              <Button disabled={busy} onClick={() => void send(item)}>
                {couple ? `Approve the ${ITEMS[item].title.toLowerCase()}` : status === "changed" ? "Ask again" : "Ask for a yes"}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
