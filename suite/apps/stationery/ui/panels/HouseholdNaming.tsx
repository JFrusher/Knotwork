import { useId } from "react";
import { HOUSEHOLD_NAMES, HOUSEHOLD_TOKEN } from "../../state/fromRoom";
import { useStationery } from "../../state/store";
import styles from "./HouseholdNaming.module.css";

const LABELS: Record<string, string> = {
  Household: "Everyone’s names",
  "Household Family": "The family name",
  "Household in Full": "Both",
};

/** How this design names a household, each way shown with one of the wedding's own. Nothing for a design that names none. */
export function HouseholdNaming() {
  const group = useId();
  const named = useStationery((s) => s.template.elements.flatMap((el) => (el.kind === "text" ? [...el.template.matchAll(HOUSEHOLD_TOKEN)] : []))[0]?.[1]);
  // A household whose ways of being named differ, so the choice can be seen.
  const example = useStationery((s) => s.rows.find((row) => row["Household"] !== row["Household Family"]) ?? s.rows[0]);
  if (!named) return null;
  return (
    <fieldset className={styles.choices}>
      <legend>Name each household by</legend>
      {Object.keys(HOUSEHOLD_NAMES).map((column) => (
        <label key={column}>
          <input type="radio" name={group} checked={named === column} onChange={() => useStationery.getState().nameHouseholds(column)} />
          <span>
            {LABELS[column]}
            {example?.[column] ? <small>{example[column]}</small> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
