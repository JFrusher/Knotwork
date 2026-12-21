"use client";

import { madeWith } from "@/lib/madeWith";
import { useState } from "react";
import { browserFontSource } from "@/lib/pdf/fontSource";
import { Button, Empty, Panel, Segmented } from "@/components/ui/controls";
import { download } from "@/lib/data/file";
import { shotListCsv } from "@/lib/group-shots/exports";
import { resolveMembers } from "@/lib/cast/resolve";
import type { Event as WeddingEvent } from "@jfrusher/knotwork";
import type { CastSlice, Guest, Seating, Shots } from "@/lib/model/types";
import { reportError } from "@/lib/sentry/report";

export function PrintPanel({
  shots,
  cast,
  guests,
  seating,
  event,
}: {
  shots: Shots;
  cast: CastSlice;
  guests: Record<string, Guest>;
  seating: Seating;
  event: WeddingEvent;
}) {
  const [pageSize, setPageSize] = useState<"A4" | "A5">("A4");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problems = shots.sections.flatMap((section) =>
    section.shots.flatMap((shot) => {
      const resolved = resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, event);
      return resolved.problems.map((problem) => ({
        shotLabel: resolved.label,
        text:
          problem.kind === "dangling"
            ? problem.detail
            : problem.kind === "declined"
              ? `${problem.name} has declined`
              : "Nobody is in this shot yet",
      }));
    }),
  );

  const slug = () =>
    (event.coupleNames || "wedding").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wedding";

  const makePdf = async () => {
    setBusy(true);
    setError(null);
    try {
      const { renderShotSheet } = await import("@/lib/group-shots/render/pdf/shotSheet");
      const bytes = await renderShotSheet(
        shots.sections,
        guests,
        seating,
        cast.roles,
        {
          fontSource: browserFontSource(),
          pageSize,
          coupleNames: event.coupleNames,
          partners: event.partners,
          generatedOn: madeWith(),
        },
        cast.customRoles,
      );
      download(`${slug()}-group-shots.pdf`, new Blob([bytes as BlobPart], { type: "application/pdf" }));
    } catch (cause) {
      reportError(cause, "group shots PDF");
      setError(cause instanceof Error ? cause.message : "The PDF could not be made.");
    } finally {
      setBusy(false);
    }
  };

  const makeCsv = () => {
    setError(null);
    try {
      download(
        `${slug()}-group-shots.csv`,
        shotListCsv(shots.sections, guests, seating, cast.roles, cast.customRoles, event),
        "text/csv",
      );
    } catch (cause) {
      reportError(cause, "group shots CSV");
      setError(cause instanceof Error ? cause.message : "The CSV could not be made.");
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <Panel title="Problems">
        {problems.length === 0 ? (
          <Empty>Nothing wrong that this list can see.</Empty>
        ) : (
          <ul className="flex flex-col gap-1">
            {problems.map((problem, index) => (
              <li key={index} className="text-sm text-danger">
                "{problem.shotLabel}" — {problem.text}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Page size">
        <Segmented
          value={pageSize}
          onChange={setPageSize}
          options={[
            { value: "A4", label: "A4" },
            { value: "A5", label: "A5" },
          ]}
        />
      </Panel>

      <div className="flex gap-2">
        <Button tone="primary" disabled={busy} onClick={() => void makePdf()}>
          {busy ? "Making the PDF…" : "Download PDF"}
        </Button>
        <Button tone="quiet" onClick={makeCsv}>
          Download CSV
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
