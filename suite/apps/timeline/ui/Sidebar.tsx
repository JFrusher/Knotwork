import { useEffect, useState } from "react";
import { useStore } from "../state/store";
import { BlocksPanel } from "./panels/BlocksPanel";
import { DayPanel } from "./panels/DayPanel";
import { FontsPanel } from "./panels/FontsPanel";
import { InspectorPanel } from "./panels/InspectorPanel";
import { StylePanel } from "./panels/StylePanel";
import { TagsPanel } from "./panels/TagsPanel";
import { TravelPanel } from "./panels/TravelPanel";
import styles from "./Sidebar.module.css";

const TABS = [
  { id: "blocks", title: "Blocks", Body: () => <><InspectorPanel /><BlocksPanel /></> },
  { id: "day", title: "Day", Body: DayPanel },
  { id: "print", title: "Print", Body: () => <><StylePanel /><FontsPanel /></> },
  { id: "more", title: "Travel & tags", Body: () => <><TravelPanel /><TagsPanel /></> },
] as const;

export function Sidebar() {
  const [tab, setTab] = useState<string>("blocks");
  const selectedId = useStore((state) => state.selectedId);

  // Picking a block on the canvas means "edit this": the Blocks tab is where it is.
  useEffect(() => {
    if (selectedId) setTab("blocks");
  }, [selectedId]);

  return (
    <aside className={styles.sidebar} aria-label="Controls">
      <div className={styles.tabs} role="tablist" aria-label="Controls">
        {TABS.map(({ id, title }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={id === tab}
            className={id === tab ? `${styles.tab} ${styles.tabOn}` : styles.tab}
            onClick={() => setTab(id)}
          >
            {title}
          </button>
        ))}
      </div>
      <div className={styles.scroll} role="tabpanel">
        {/* Only the open tab is mounted: none of these panels keeps state worth keeping. */}
        {TABS.filter(({ id }) => id === tab).map(({ id, Body }) => (
          <Body key={id} />
        ))}
      </div>
    </aside>
  );
}
