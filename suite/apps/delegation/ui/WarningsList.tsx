import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { delegationDoc } from "../state/store";
import { useCover, useStore } from "../state/store";
import styles from "./WarningsList.module.css";

export function WarningsList() {
  const cover = useCover();
  const select = useStore((state) => state.select);
  const jobs = useKnotworkStore((state) => delegationDoc(state.doc).jobs.filter((job) => job.blockId !== null).length);

  if (jobs === 0) return <p className={styles.clear}>No jobs yet.</p>;

  if (cover.warnings.length === 0) {
    return <p className={styles.clear}>Every job has somebody, and nobody is in two places.</p>;
  }

  return (
    <ul className={styles.list}>
      {cover.warnings.map((warning) => (
        <li
          key={`${warning.kind}-${warning.jobIds.join("-")}`}
          className={warning.severity === "conflict" ? styles.conflict : styles.advisory}
        >
          <button
            type="button"
            className={styles.button}
            onClick={() => select(warning.jobIds[0] ?? null)}
          >
            {warning.message}
          </button>
        </li>
      ))}
    </ul>
  );
}
