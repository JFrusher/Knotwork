import { assigneeNames, blockFor, isOrphan } from "../../core/model/types";
import { formatClock } from "@/lib/minutes";
import { useHelperLinks } from "@/lib/helpers/links";
import { useDelegationDoc, useStore } from "../../state/store";
import { Button, Panel, SelectField, TextArea, TextField } from "@/components/ui/fields";
import { JobLinksField } from "@/components/jobs/JobLinks";
import styles from "./JobPanel.module.css";

export function JobPanel() {
  const doc = useDelegationDoc();
  const selectedJobId = useStore((state) => state.selectedJobId);
  const updateJob = useStore((state) => state.updateJob);
  const deleteJob = useStore((state) => state.deleteJob);
  const tickedBy = useHelperLinks((state) => state.ticks);

  const job = doc.jobs.find((entry) => entry.id === selectedJobId && entry.blockId !== null);
  if (!job) {
    return (
      <Panel title="Job" data-tour="delegation.jobs">
        <p className={styles.none}>Pick a job on the board to edit it.</p>
      </Panel>
    );
  }

  const block = blockFor(doc, job);
  const orphan = isOrphan(doc, job);
  const who = assigneeNames(doc, job);
  const ticker = tickedBy[job.id];

  return (
    <Panel title="Job" data-tour="delegation.jobs">
      <TextField label="Job" value={job.label} onChange={(label) => updateJob(job.id, { label })} />

      <SelectField
        label="During"
        value={job.blockId ?? ""}
        options={[
          { value: "", label: "— move to the Checklist —" },
          ...(orphan && job.blockId !== null
            ? [{ value: job.blockId, label: "— block deleted —" }]
            : []),
          ...(doc.day?.blocks ?? [])
            .slice()
            .sort((a, b) => a.startMin - b.startMin)
            .map((entry) => ({
              value: entry.id,
              label: `${formatClock(entry.startMin)}  ${entry.label}`,
            })),
        ]}
        onChange={(blockId) => updateJob(job.id, { blockId: blockId === "" ? null : blockId })}
      />

      {orphan ? (
        <p className={styles.trouble}>
          The block this hung off is not in the day any more. Move it to another block, or
          delete it.
        </p>
      ) : (
        <p className={styles.when}>
          {formatClock(block?.startMin ?? 0)}
          {block?.moment ? " · a moment" : ` – ${formatClock(block?.endMin ?? 0)}`}
          {block?.location ? ` · ${block.location}` : ""}
        </p>
      )}

      <p className={who.length > 0 ? styles.who : styles.nobody}>
        {who.length > 0 ? who.join(", ") : "Nobody on it yet"}
      </p>

      {ticker !== undefined ? (
        <p className={styles.when}>
          ✓ Ticked done on the day by {doc.people.find((person) => person.id === ticker)?.name ?? "a helper"}
        </p>
      ) : null}

      <JobLinksField key={job.id} links={job.links} onChange={(links) => updateJob(job.id, { links })} />

      <TextArea label="Notes" value={job.notes} onChange={(notes) => updateJob(job.id, { notes })} />

      <Button variant="quiet" onClick={() => deleteJob(job.id)} title="Delete this job">
        Delete job
      </Button>
    </Panel>
  );
}
