import { useRevealOnPhone } from "@/components/shell/LandscapeGate";
import { AddressBook } from "@/components/suppliers/AddressBook";
import { supplierSchema, type Supplier } from "@/lib/planner/suppliers";
import { useDelegationDoc, useStore } from "../state/store";
import { CrewPanel } from "./panels/CrewPanel";
import { DayPanel } from "./panels/DayPanel";
import { JobPanel } from "./panels/JobPanel";
import styles from "./Sidebar.module.css";

export function Sidebar() {
  // On a phone the panels sit below the board: picking a job takes you to them.
  const aside = useRevealOnPhone<HTMLElement>(useStore((s) => s.selectedJobId));
  const addTeam = useStore((s) => s.addTeam);
  // Only teams that are somebody: a name the book would take, not the one a new row starts with.
  const here = useDelegationDoc().teams.flatMap(({ name, tag, phone, email }): Supplier[] => {
    const read = supplierSchema.safeParse({ name, tag, phone, email });
    return read.success && read.data.name !== "New team" ? [read.data] : [];
  });
  return (
    <aside ref={aside} className={styles.sidebar}>
      <DayPanel />
      <JobPanel />
      <CrewPanel />
      <AddressBook here={here} onAdd={(supplier) => addTeam(supplier)} />
    </aside>
  );
}
