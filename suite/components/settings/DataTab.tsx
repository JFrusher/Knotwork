"use client";

import { useCallback, useRef, useState } from "react";
import { CloudOff, Download, FileUp, History, Share2, Upload } from "lucide-react";
import { migrate, serialise } from "@jfrusher/knotwork";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { Button, Notice, Panel } from "@/components/ui/controls";
import { reconcileLoadedDocument } from "@/lib/seating/normalise";
import { useConfirm } from "@/components/ui/Confirm";
import { describe, hasContent, summarise } from "@/lib/model/content";
import { promoteSources } from "@/lib/model/promote";
import { useCopies } from "@/lib/store/copies";
import { GuestLinkPanel } from "@/components/shell/GuestLinkPanel";
import { KeptCopies } from "@/components/shell/KeptCopies";
import { WeddingChoice } from "@/components/shell/WeddingChoice";
import { useGuestImport } from "@/components/shell/guestImportPanel";
import { useSyncPanel } from "@/components/shell/syncPanel";
import { download, readTextFile } from "@/lib/data/file";
import { toTemplate } from "@/lib/data/template";
import { downloadWedding } from "@/lib/data/backup";
import { reportError } from "@/lib/sentry/report";

/**
 * Everything that moves data in or out of the machine, in one place.
 *
 * There is no server to hold a backup, so the export button is the only copy
 * the user will ever have — it takes one press, and it writes the whole
 * document rather than a slice.
 */
export function DataTab() {
  const status = useKnotworkStore((s) => s.status);
  // Until then there is nothing to save: a press this early wrote an empty file.
  const opening = status === "idle" || status === "loading";
  const error = useKnotworkStore((s) => s.error);
  const saveError = useKnotworkStore((s) => s.saveError);
  const savedAt = useKnotworkStore((s) => s.savedAt);
  const replaceDocument = useKnotworkStore((s) => s.replaceDocument);
  const guestCount = useKnotworkStore((s) => Object.keys(s.doc.guests).length);
  const cloudStatus = useKnotworkStore((s) => s.cloudStatus);
  const cloudError = useKnotworkStore((s) => s.cloudError);
  const cloudConflicts = useKnotworkStore((s) => s.cloudConflicts);
  const showSync = useSyncPanel((s) => s.show);

  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const showImport = useGuestImport((s) => s.show);
  const jsonInput = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();

  const exportJson = useCallback(() => {
    setProblem(null);
    try {
      downloadWedding();
      setNotice("Backup written to your downloads.");
    } catch (cause) {
      reportError(cause, "backup download");
      setProblem(
        `That could not be exported: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  }, []);

  const importJson = useCallback(
    async (file: File) => {
      setProblem(null);
      setNotice(null);
      try {
        const parsed: unknown = JSON.parse(await readTextFile(file));
        // Through the contract's own reader, so a file it would refuse never
        // reaches the store — and so a restore cannot be a silent downgrade.
        migrate(parsed);
        const { raw, status, cloudStatus } = useKnotworkStore.getState();
        // An unreadable wedding cannot be listed as a copy, and restoring is its way out.
        if (status === "ready" && hasContent(summarise(raw))) {
          const yes = await confirm({
            title: "Restore from this file?",
            body: `${describe(summarise(promoteSources(parsed).raw))} replaces the wedding open now${
              cloudStatus !== "disabled" ? " — on your account too, for anyone else on it" : ""
            }. The one open now is kept as a copy here.`,
            action: "Restore it",
          });
          if (!yes) return;
          await useCopies.getState().keep(useKnotworkStore.getState().raw, `Replaced by restoring ${file.name}.`);
        }
        replaceDocument(parsed);
        // A restored file may record a seat on the table and not on the guest.
        reconcileLoadedDocument();
        setNotice(`Restored from ${file.name}.`);
      } catch (cause) {
        reportError(cause, "restoring a backup");
        setProblem(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [confirm, replaceDocument],
  );

  return (
    <div>
      <p className="mb-6 text-sm text-slate">
        {guestCount} {guestCount === 1 ? "guest" : "guests"} on this device
        {savedAt ? `, saved ${new Date(savedAt).toLocaleTimeString()}` : ""}.
      </p>

      {status === "error" ? (
        <Notice tone="danger">
          {error} Nothing has been written over it — export a backup below and restore a good copy.
        </Notice>
      ) : null}
      {saveError ? (
        <Notice tone="danger">
          {saveError} What is on screen has not been stored on this device — export a backup
          below before closing this page.
        </Notice>
      ) : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {notice ? <Notice tone="ok">{notice}</Notice> : null}

      {/* First, when it is asked: nothing syncs until it is answered. */}
      <WeddingChoice />

      <Panel title="Backup">
        <p className="mb-3 text-sm text-slate">
          One file holding the whole wedding — guests, seating, the day, the crew and the
          stationery. It never leaves this machine unless you send it somewhere.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportJson} disabled={opening} icon={Download} tone="primary">
            Export backup
          </Button>
          <Button onClick={() => jsonInput.current?.click()} disabled={opening} icon={Upload}>
            Restore from file
          </Button>
          <input
            ref={jsonInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void importJson(file);
            }}
          />
        </div>
      </Panel>

      <Panel title="Pass it on">
        <p className="mb-3 text-sm text-slate">
          Your plan as a template for another couple: the day, the room, the ceremony, the boxes, the drinks and the jobs.
          Every guest, helper, cost and vow is taken out, and your suppliers&rsquo; phone numbers and emails. Supplier names
          stay, and so does anything you typed into a label, a place or a note, like a photo called &ldquo;Alex&rsquo;s
          family&rdquo; or a number to ring, so read it before you share it. They start from it with Restore from file.
        </p>
        <Button
          icon={Share2}
          disabled={opening}
          onClick={() => {
            download("wedding-template.knotwork.json", serialise(toTemplate(useKnotworkStore.getState().raw)));
            setNotice("Template written to your downloads.");
          }}
        >
          Export as a template
        </Button>
      </Panel>

      {/*
        Absent entirely without an account. `cloudStatus` is "disabled" until
        `startCloudSync` finds both a configured deployment and a wedding, so
        the local-only user never sees a section about a cloud they have not
        opted into.
      */}
      {cloudStatus !== "disabled" && cloudStatus !== "choosing" ? (
        <Panel title="Cloud">
          {cloudStatus === "conflict" && cloudConflicts.length > 0 ? (
            <p className="text-sm text-slate">
              You and someone else changed the same {cloudConflicts.length === 1 ? "thing" : `${cloudConflicts.length} things`} at
              once. Everything else is merged; choose between the two side by side in Sync &amp; history.
            </p>
          ) : cloudStatus === "queued" ? (
            <p className="flex items-center gap-2 text-sm text-slate">
              <CloudOff size={16} /> You&rsquo;re offline. Changes will sync once you&rsquo;re back
              online.
            </p>
          ) : cloudStatus === "error" ? (
            <p className="text-sm text-slate">{cloudError ?? "The cloud could not be reached."}</p>
          ) : (
            <p className="text-sm text-slate">Synced to your account.</p>
          )}
          <div className="mt-3">
            <Button
              icon={History}
              onClick={showSync}
            >
              Sync &amp; history
            </Button>
          </div>
        </Panel>
      ) : null}

      {/*
        The guest link publishes a reduced, separately-keyed snapshot for
        people with no account — and here is where it is taken down.
      */}
      {/* Titled by its own panel ("A link for the guests"); wrapping it in a
          second one printed two headings for one section. */}
      <GuestLinkPanel />

      <KeptCopies onDone={setNotice} />

      <Panel title="Guest list">
        <p className="mb-3 text-sm text-slate">
          A CSV from wherever the replies arrived. You see exactly what changes before anything
          does — nobody is duplicated, and nobody is unseated.
        </p>
        <Button onClick={showImport} icon={FileUp}>
          Import guests
        </Button>
      </Panel>
    </div>
  );
}
