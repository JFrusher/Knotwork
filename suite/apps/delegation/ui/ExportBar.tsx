import { useState } from "react";
import { blocking } from "../core/jobs/coverage";
import { browserFontSource } from "@/lib/pdf/fontSource";
import { download } from "../state/projectIO";
import { useDelegationDoc, useCover, useStore } from "../state/store";
import { Button } from "@/components/ui/fields";
import styles from "./ExportBar.module.css";
import { reportError } from "@/lib/sentry/report";

type Piece = "job-list" | "person-sheets" | "team-sheets";

const LABELS: Record<Piece, string> = {
  "job-list": "Job list",
  "person-sheets": "Sheet per person",
  "team-sheets": "Sheet per team",
};

export function ExportBar() {
  const doc = useDelegationDoc();
  const cover = useCover();
  const setNotice = useStore((state) => state.setNotice);
  const [piece, setPiece] = useState<Piece>("job-list");
  const [busy, setBusy] = useState(false);

  const clashes = blocking(cover.warnings);
  const reason =
    // The job list is the day's; a person's or team's sheet carries their tasks too.
    !doc.jobs.some((job) => piece !== "job-list" || job.blockId !== null)
      ? "Add a job first."
      : clashes.length > 0
        ? `Fix ${clashes.length} clash${clashes.length === 1 ? "" : "es"} first — a sheet that has somebody in two places is worse than none.`
        : null;

  const make = async () => {
    setBusy(true);
    try {
      const fontSource = browserFontSource();
      const generatedOn = `Made with Knotwork, ${new Date().toLocaleDateString()}`;
      const { renderAllPersonSheets, renderAllTeamSheets, renderJobList } = await import(
        "../render/pdf/jobSheets"
      );
      const bytes =
        piece === "job-list"
          ? await renderJobList(doc, { fontSource, generatedOn })
          : piece === "person-sheets"
            ? await renderAllPersonSheets(doc, { fontSource, generatedOn })
            : await renderAllTeamSheets(doc, { fontSource, generatedOn });

      const slug = (doc.day?.coupleNames ?? "wedding")
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      download(bytes, `${slug || "wedding"}-${piece}.pdf`);
    } catch (error) {
      reportError(error, "job sheets PDF");
      setNotice(
        `The PDF could not be made: ${error instanceof Error ? error.message : "unknown problem"}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-tour="delegation.export" className={styles.bar}>
      <select
        className={styles.select}
        value={piece}
        aria-label="Printed piece"
        onChange={(event) => setPiece(event.target.value as Piece)}
      >
        {Object.entries(LABELS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>

      <Button
        variant="primary"
        disabled={busy || reason !== null}
        onClick={() => void make()}
        {...(reason === null ? {} : { title: reason })}
      >
        {busy ? "Making the PDF…" : "Download PDF"}
      </Button>

      {reason && <span className={styles.reason}>{reason}</span>}
    </div>
  );
}
