import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { timelineDoc } from "@/lib/model/slices";
import { useSchedule, useStore } from "../state/store";
import styles from "./WarningsList.module.css";

export function WarningsList() {
  const schedule = useSchedule();
  const select = useStore((state) => state.select);

  const planned = useKnotworkStore((state) => timelineDoc(state.doc).blocks.length);

  if (planned === 0) {
    return (
      <p data-tour="timeline.problems" className={styles.clear}>
        Nothing planned yet.
      </p>
    );
  }

  if (schedule.conflicts.length === 0) {
    return (
      <p data-tour="timeline.problems" className={styles.clear}>
        Nothing collides. {schedule.slack.toCurfewMin >= 0 ? "The day fits." : ""}
      </p>
    );
  }

  return (
    <ul data-tour="timeline.problems" className={styles.list}>
      {schedule.conflicts.map((conflict) => (
        <li
          key={`${conflict.kind}-${conflict.blockIds.join("-")}`}
          className={conflict.severity === "conflict" ? styles.conflict : styles.advisory}
        >
          <button
            type="button"
            className={styles.button}
            onClick={() => select(conflict.blockIds[0] ?? null)}
          >
            {conflict.message}
          </button>
        </li>
      ))}
    </ul>
  );
}
