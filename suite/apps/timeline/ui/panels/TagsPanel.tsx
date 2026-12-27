import { useState } from "react";
import { allTags } from "../../core/model/tags";
import Link from "next/link";
import { formatClock } from "@/lib/minutes";
import { readCrew } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { cardOf } from "@/lib/suppliers/arrivals";
import { useStore, useTimelineDoc } from "../../state/store";
import { Button, Panel, TextArea, TextField, TimeField } from "@/components/ui/fields";
import styles from "./TagsPanel.module.css";

export function TagsPanel() {
  const doc = useTimelineDoc();
  const wedding = useKnotworkStore((state) => state.doc);
  const { teams } = readCrew(wedding);
  const setTagDetail = useStore((state) => state.setTagDetail);
  const removeTagDetail = useStore((state) => state.removeTagDetail);
  const [open, setOpen] = useState<string | null>(null);

  const summaries = allTags(doc);
  const used = summaries.filter((summary) => !summary.orphan);
  const orphans = summaries.filter((summary) => summary.orphan);

  const nameOf = (tag: string) => {
    const card = teams.find((team) => team.tag === tag);
    return (card ? cardOf(card, doc.tagDetails).displayName : doc.tagDetails.find((entry) => entry.tag === tag)?.displayName) || tag;
  };

  const editor = (tag: string) => {
    const detail = doc.tagDetails.find((entry) => entry.tag === tag) ?? { tag };
    const card = teams.find((team) => team.tag === tag);
    const shown = card && cardOf(card, doc.tagDetails);
    return (
      <div className={styles.detail}>
        {card && shown ? (
          <>
            <p className={styles.empty}>
              {shown.displayName}. {shown.phone || "No phone number yet"}.{" "}
              {shown.arrivalMin === null ? "No arrival time yet." : `Arrives ${formatClock(shown.arrivalMin)}.`} Set these on their card in{" "}
              <Link href="/delegation" className="underline">
                Delegation
              </Link>
              .
            </p>
            {card.phone === "" && detail.phone ? (
              // Typed here before their card had the phone, so only here can it go.
              <Button variant="quiet" onClick={() => setTagDetail({ ...detail, phone: "" })}>
                Remove this number
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <TextField
              label="Name"
              value={detail.displayName ?? ""}
              placeholder={tag}
              onChange={(displayName) => setTagDetail({ ...detail, displayName })}
            />
            <TextField
              label="Phone"
              value={detail.phone ?? ""}
              onChange={(phone) => setTagDetail({ ...detail, phone })}
            />
            <TimeField
              label="Arrives"
              value={detail.arrivalMin ?? null}
              onChange={(min) => setTagDetail({ ...detail, arrivalMin: min })}
              onClear={() => setTagDetail({ ...detail, arrivalMin: null })}
            />
          </>
        )}
        <TextArea
          label="Notes"
          rows={2}
          value={detail.notes ?? ""}
          onChange={(notes) => setTagDetail({ ...detail, notes })}
        />
      </div>
    );
  };

  return (
    <Panel title="Tags">
      {used.length === 0 && <p className={styles.empty}>Tag a block and it will appear here.</p>}

      <ul className={styles.list}>
        {used.map((summary) => (
          <li key={summary.tag}>
            <button
              type="button"
              className={styles.row}
              onClick={() => setOpen(open === summary.tag ? null : summary.tag)}
              aria-expanded={open === summary.tag}
            >
              <span className={styles.name}>{nameOf(summary.tag)}</span>
              <span className={styles.count}>{summary.count}</span>
            </button>
            {open === summary.tag && editor(summary.tag)}
          </li>
        ))}
      </ul>

      {orphans.length > 0 && (
        <div className={styles.orphans}>
          <h3 className={styles.orphanTitle}>No longer on any block</h3>
          <ul className={styles.list}>
            {orphans.map((summary) => (
              <li key={summary.tag} className={styles.orphanRow}>
                <span className={styles.name}>{nameOf(summary.tag)}</span>
                <Button variant="quiet" onClick={() => removeTagDetail(summary.tag)}>
                  Forget
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
