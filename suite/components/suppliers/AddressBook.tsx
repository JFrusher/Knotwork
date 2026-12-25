"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Panel } from "@/components/ui/controls";
import { browserClient } from "@/lib/accounts/browserClient";
import type { PersonRecord } from "@/lib/accounts/store";
import { useConfirm } from "@/components/ui/Confirm";
import { forgetSupplier, readBook, saveSuppliers, stars, supplierSchema, type AddressBook as Book, type Supplier } from "@/lib/planner/suppliers";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

async function plans(weddingId: string): Promise<boolean> {
  const client = browserClient();
  const user = client && (await client.auth.getUser()).data.user;
  if (!user) return false;
  const response = await fetch(`/api/accounts/members?wedding=${encodeURIComponent(weddingId)}`);
  if (!response.ok) throw new Error(`members: ${response.status}`);
  const { people } = (await response.json()) as { people: PersonRecord[] };
  return people.some((person) => person.userId === user.id && person.role === "planner");
}

/** A planner's suppliers, kept between weddings. `here` are this wedding's; `onAdd` puts one of theirs on it. */
export function AddressBook({ here, onAdd }: { here: Supplier[]; onAdd: (supplier: Supplier) => void }) {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [read, setRead] = useState<{ wedding: string; book: Book } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();

  const load = useCallback(async (wedding: string) => {
    if (await plans(wedding)) setRead({ wedding, book: await readBook() });
  }, []);

  useEffect(() => {
    if (weddingId) load(weddingId).catch((cause: unknown) => reportError(cause, "reading the address book"));
  }, [weddingId, load]);

  if (!weddingId || read?.wedding !== weddingId) return null;
  const { suppliers, account } = read.book;
  const named = new Set(here.map((supplier) => supplier.name));
  const kept = new Set(suppliers.map((supplier) => supplier.name));
  const unsaved = here.filter((supplier) => !kept.has(supplier.name));

  async function change(run: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await run();
      await load(weddingId!);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function forget(account: string, name: string) {
    const yes = await confirm({ title: `Remove ${name} from your address book?`, body: "Your rating, notes and files about them are deleted too.", action: "Remove", tone: "danger" });
    if (yes) await change(() => forgetSupplier(account, name));
  }

  return (
    <Panel title="Your address book">
      {suppliers.length === 0 ? <p className="text-xs text-slate">Suppliers you save here can be used on your other weddings.</p> : null}
      <ul className="divide-y divide-charcoal/10">
        {suppliers.map((supplier) => (
          <li key={supplier.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="min-w-0">
              <span className="block text-sm text-charcoal">{supplier.name}</span>
              <span className="block text-xs text-slate">{[supplier.rating ? stars(supplier.rating) : "", supplier.tag, supplier.phone, supplier.email].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="flex gap-1">
              {named.has(supplier.name) ? null : (
                <Button onClick={() => onAdd(supplierSchema.parse(supplier))}>
                  Add<span className="sr-only"> {supplier.name} to this wedding</span>
                </Button>
              )}
              <Button disabled={busy} onClick={() => void forget(account, supplier.name)}>
                Remove<span className="sr-only"> {supplier.name} from your address book</span>
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {unsaved.length > 0 ? (
        <div className="mt-2">
          <Button disabled={busy} onClick={() => void change(() => saveSuppliers(account, unsaved))}>
            Save this wedding’s suppliers ({unsaved.length})
          </Button>
        </div>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </Panel>
  );
}
