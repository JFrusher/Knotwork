import { useSay } from "@/lib/words/useWords";
import { memo, useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useStationery } from "../state/store";
import { Panel } from "./controls";
import { NAV, navCounts } from "./nav";
import styles from "./Sidebar.module.css";

function SidebarInner() {
  const say = useSay();
  // Counts and the selected element's kind, nothing else. These change when the
  // design gains or loses something — not while it is being dragged — so the
  // panels below re-render on the events a person would expect them to.
  const counts = useStationery(useShallow(navCounts));
  // One section at a time: a tab strip, not an accordion of twenty panels.
  const [tab, setTab] = useState("design");

  // Picking something on the card means "edit this": the Design tab is where it is.
  useEffect(() => {
    if (counts.selectedKind) setTab("design");
  }, [counts.selectedKind]);

  const current = NAV.find((s) => s.id === tab) ?? NAV[0]!;

  return (
    <aside data-tour="placecards.sidebar" className={styles.sidebar} aria-label="Controls">
      <div className={styles.tabs} role="tablist" aria-label="Controls">
        {NAV.map((section) => {
          const title = say(typeof section.title === "string" ? section.title : section.title(counts));
          return (
            <button
              key={section.id}
              id={`stationery-tab-${section.id}`}
              type="button"
              role="tab"
              aria-selected={section.id === current.id}
              aria-controls="stationery-tabpanel"
              className={section.id === current.id ? `${styles.tab} ${styles.tabOn}` : styles.tab}
              onClick={() => setTab(section.id)}
            >
              <span className={styles.tabIcon}>{section.icon}</span>
              <span>{title}</span>
            </button>
          );
        })}
      </div>

      <div
        className={styles.scroll}
        id="stationery-tabpanel"
        role="tabpanel"
        aria-labelledby={`stationery-tab-${current.id}`}
      >
        {NAV.map((section) => (
          // Kept mounted, only hidden, so a panel's own open and closed state survives a tab change.
          <div key={section.id} hidden={section.id !== current.id} className={styles.sectionBody}>
            {section.items.map(({ id, title, Component, open, badge, active: isActive }) => (
              <Panel
                key={id}
                title={say(typeof title === "string" ? title : title(counts))}
                open={open}
                badge={badge?.(counts)}
                active={isActive?.(counts) ?? false}
              >
                <Component />
              </Panel>
            ))}
          </div>
        ))}
      </div>
    </aside>
  );
}

/**
 * The sidebar subscribes only to counts, so the whole control column does not
 * re-render every time App does — which, during a drag, is every frame. Each
 * panel subscribes to its own slice of the store and re-renders only when that
 * slice changes.
 */
export const Sidebar = memo(SidebarInner);
