import { useEffect, useMemo, useRef, useState } from "react";
import { assigneeNames, type DelegationDoc, type Job } from "../../core/model/types";
import type { Warning } from "../../core/jobs/coverage";
import { formatClock } from "@/lib/minutes";
import { useDelegationDoc, useCover, useStore } from "../../state/store";
import { JobLinksLine } from "@/components/jobs/JobLinks";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { readSeating, readTableSetups } from "@/lib/model/slices";
import { hiddenToolIds } from "@/lib/model/toolbox";
import styles from "./Board.module.css";

/**
 * The day as a column of blocks in clock order, each holding its jobs.
 *
 * Not a Gantt: Timeline already draws the day to scale, and what this view is
 * for is working down a list and putting names against it. Blocks with no jobs
 * stay, because an empty block is where the next job goes; a narrow screen
 * folds them behind a button.
 */
export function Board() {
  const doc = useDelegationDoc();
  const cover = useCover();
  const selectedJobId = useStore((state) => state.selectedJobId);
  const filter = useStore((state) => state.filter);
  const select = useStore((state) => state.select);
  const addJob = useStore((state) => state.addJob);
  const [wholeDay, setWholeDay] = useState(false);
  const wedding = useKnotworkStore((state) => state.doc);

  // The button goes once pressed, so the keyboard moves to the job it made.
  const made = useRef<string | null>(null);
  useEffect(() => {
    if (!made.current) return;
    document.querySelector<HTMLElement>(`[data-charis="job:${made.current}"] button`)?.focus();
    made.current = null;
  });

  const blocks = useMemo(
    () => [...(doc.day?.blocks ?? [])].sort((a, b) => a.startMin - b.startMin || a.lane.localeCompare(b.lane)),
    [doc.day],
  );

  const shown = (job: Job): boolean => {
    if (filter.personId !== null && !job.personIds.includes(filter.personId)) return false;
    if (filter.teamId !== null) {
      const members = doc.people
        .filter((person) => person.teamId === filter.teamId)
        .map((person) => person.id);
      const held = job.teamId === filter.teamId || job.personIds.some((id) => members.includes(id));
      if (!held) return false;
    }
    if (filter.unassignedOnly && job.personIds.length > 0) return false;
    return true;
  };

  const filtering =
    filter.personId !== null || filter.teamId !== null || filter.unassignedOnly;

  // Only the day is here: a job with no block is a task, and the Checklist's.
  const orphans = doc.jobs.filter(
    (job) =>
      job.blockId !== null && !blocks.some((block) => block.id === job.blockId) && shown(job),
  );

  if (doc.day === null) {
    return (
      <div className={styles.empty}>
        <h2>No day yet</h2>
        <p>
          Each job hangs off a part of the day, and the day is the Timeline&rsquo;s. Add it there first, and it
          shows here.
        </p>
      </div>
    );
  }

  // The setups some table is laid with: what a job to set the tables goes by.
  const tables = readSeating(wedding).tables;
  const setups = hiddenToolIds(wedding).has("tables") ? [] : readTableSetups(wedding).setups.filter((setup) => setup.tableIds.some((id) => tables[id]));
  const unasked = setups.length > 0 && !doc.jobs.some((job) => job.links?.with.some((ref) => ref.kind === "setup" && setups.some((setup) => setup.id === ref.ref)));
  const setTheTables = () => {
    setWholeDay(true);
    // The first part of the day, for want of knowing better: the job's own panel moves it.
    made.current = addJob(blocks[0]!.id, { label: "Set the tables", links: { with: setups.map((setup) => ({ kind: "setup" as const, ref: setup.id })), at: [], nextTo: [], also: [] } });
  };

  // A narrow screen leaves out the parts with no jobs, unless that is every part or the whole day is asked for.
  const busy = blocks.filter((block) => doc.jobs.some((job) => job.blockId === block.id)).length;
  const foldable = !filtering && busy > 0 && busy < blocks.length;

  return (
    <div className={styles.board}>
      {foldable && (
        <button type="button" className={styles.wholeDay} onClick={() => setWholeDay(!wholeDay)}>
          {wholeDay ? "Only parts with jobs" : `Show the whole day (${blocks.length - busy} with no jobs)`}
        </button>
      )}
      {unasked && blocks.length > 0 && (
        <button type="button" className={styles.add} onClick={setTheTables}>
          Add “Set the tables”
        </button>
      )}
      {orphans.length > 0 && (
        <section className={styles.orphans}>
          <h2 className={styles.orphanHead}>
            Work that has lost its place — {orphans.length} job
            {orphans.length === 1 ? "" : "s"}
          </h2>
          <ul className={styles.jobs}>
            {orphans.map((job) => (
              <JobRow key={job.id} doc={doc} trouble={cover.byJob.get(job.id) ?? []} job={job} selected={job.id === selectedJobId} onSelect={select} />
            ))}
          </ul>
        </section>
      )}

      {blocks.map((block) => {
        const jobs = doc.jobs.filter((job) => job.blockId === block.id && shown(job));
        const hidden = doc.jobs.filter((job) => job.blockId === block.id).length - jobs.length;

        // With no filter on, an empty block stays: it is where the next job
        // goes. While filtering, it is only noise between the answers.
        if (filtering && jobs.length === 0) return null;

        return (
          <section key={block.id} className={foldable && !wholeDay && jobs.length === 0 ? `${styles.block} ${styles.bare}` : styles.block}>
            <header className={styles.head}>
              <span className={styles.time}>{formatClock(block.startMin)}</span>
              <span className={styles.label}>
                {block.label}
                {block.moment && <span className={styles.moment} title="A moment" />}
              </span>
              <span className={styles.meta}>
                {[block.lane, block.location].filter(Boolean).join(" · ")}
                {block.moment ? "" : ` · to ${formatClock(block.endMin)}`}
              </span>
              <button
                type="button"
                className={styles.add}
                title={`Add a job during ${block.label}`}
                onClick={() => {
                  // A first job here must not fold away the parts around it.
                  if (jobs.length === 0) setWholeDay(true);
                  addJob(block.id);
                }}
              >
                + Job
              </button>
            </header>

            {jobs.length === 0 ? (
              <p className={styles.none}>
                {hidden > 0 ? `${hidden} job${hidden === 1 ? "" : "s"} hidden by the filter` : "No jobs"}
              </p>
            ) : (
              <ul className={styles.jobs}>
                {jobs.map((job) => (
                  <JobRow
                    key={job.id}
                    doc={doc}
                    trouble={cover.byJob.get(job.id) ?? []}
                    job={job}
                    selected={job.id === selectedJobId}
                    onSelect={select}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

// Top level, not inside Board: a component declared in a render is a new type
// every render, so React rebuilt every row on every edit.
function JobRow({
  doc,
  trouble,
  job,
  selected,
  onSelect,
}: {
  doc: DelegationDoc;
  trouble: Warning[];
  job: Job;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const who = assigneeNames(doc, job);
  const worst = trouble.find((warning) => warning.severity === "conflict") ?? trouble[0];
  const severity = trouble.some((warning) => warning.severity === "conflict")
    ? styles.conflict
    : trouble.length > 0
      ? styles.advisory
      : "";

  return (
    <li data-charis={`job:${job.id}`} className={[styles.job, selected ? styles.selected : "", severity].filter(Boolean).join(" ")}>
      <button type="button" className={styles.pick} onClick={() => onSelect(job.id)}>
        <span className={styles.jobLabel}>{job.label}</span>
        <span className={who.length > 0 ? styles.who : styles.nobody}>
          {who.length > 0 ? who.join(", ") : "nobody yet"}
        </span>
        <JobLinksLine links={job.links} />
        {worst && <span className={worst.severity === "conflict" ? styles.warning : styles.note}>{worst.message}</span>}
      </button>
    </li>
  );
}
