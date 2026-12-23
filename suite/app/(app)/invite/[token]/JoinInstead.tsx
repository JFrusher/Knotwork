"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { todayIso } from "@/lib/dates";
import { closeWedding } from "@/lib/store/openWedding";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

interface Own {
  weddingId: string;
  me: string;
  names: string;
}

async function read<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
}

const count = (guests: unknown) => (typeof guests === "object" && guests !== null ? Object.keys(guests).length : 0);

/**
 * The wedding in the way, when it is safe to offer to delete it: the person's
 * own, with nobody else on it and no guests, on the account or on this device.
 */
async function emptyWedding(me: string): Promise<Own | null> {
  const { weddings } = await read<{ weddings: { weddingId: string; role: string; names: string }[] }>(`/api/accounts/weddings?today=${todayIso()}`);
  const own = weddings.find((w) => w.role === "partner");
  if (!own) return null;
  const id = encodeURIComponent(own.weddingId);
  const [{ people }, { document }] = await Promise.all([
    read<{ people: unknown[] }>(`/api/accounts/members?wedding=${id}`),
    read<{ document: { guests?: unknown } | null }>(`/api/documents?wedding=${id}`),
  ]);
  const local = useKnotworkStore.getState();
  if (people.length !== 1 || count(document?.guests) > 0 || (local.weddingId === own.weddingId && count(local.doc.guests) > 0)) return null;
  return { weddingId: own.weddingId, me, names: own.names };
}

/**
 * Someone who signed up before their partner's invite reached them has an
 * empty wedding of their own, and one of the couple is on one at a time. This
 * deletes it and joins, on their say-so.
 */
export function JoinInstead({ me, onLeft }: { me: string; onLeft: () => void }) {
  const [own, setOwn] = useState<Own | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  useEffect(() => {
    let gone = false;
    emptyWedding(me)
      .then((found) => !gone && setOwn(found))
      .catch((cause: unknown) => !gone && setProblem(cause instanceof Error ? cause.message : String(cause)));
    return () => {
      gone = true;
    };
  }, [me]);

  async function swap(wedding: Own) {
    const yes = await confirm({
      title: "Delete your empty wedding and join this one?",
      body: `${wedding.names ? `“${wedding.names}”` : "Your own wedding"} has no guests yet. Its names, date and anything else you added are deleted for good.`,
      action: "Delete mine and join",
      tone: "danger",
    });
    if (!yes) return;
    setBusy(true);
    const response = await fetch("/api/accounts/members", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weddingId: wedding.weddingId, userId: wedding.me }),
    });
    if (!response.ok) {
      setProblem("Your own wedding could not be deleted, so nothing has changed. Please try again.");
      setBusy(false);
      return;
    }
    if (useKnotworkStore.getState().weddingId === wedding.weddingId) await closeWedding();
    onLeft();
  }

  if (problem) return <p role="alert" className="mt-4 text-sm text-danger">{problem}</p>;
  if (!own) return null;
  return (
    <div className="mt-4">
      <Button tone="primary" disabled={busy} onClick={() => void swap(own)}>
        Delete my empty wedding and join
      </Button>
    </div>
  );
}
