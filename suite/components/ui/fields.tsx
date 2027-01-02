/**
 * The labelled fields Timeline and Delegation build their side panels from.
 *
 * The two shipped byte-identical copies of this file and its stylesheet — one
 * was made by copying the other, and both then stayed still. Holding it once
 * means a change to how a number field behaves reaches both tools, which is
 * what anyone looking at them would already assume.
 *
 * Stationery has a set of its own that is genuinely different: different names,
 * different components, a `SubGroup` and a `Hint` these two have no use for.
 * Merging it would mean renaming through its nine panels to buy a consistency
 * the shared tokens already deliver, so it keeps its own.
 *
 * The clock helpers come from Timeline, which owns the day: it is the tool that
 * publishes the resolved times everything else reads, so it is the one that
 * should decide what "17:30" means. Delegation held an identical copy.
 *
 * These read the token names the three sibling tools share, so they render
 * correctly only inside one of those scopes.
 */

import { useEffect, useId, useState, type ReactNode } from "react";
import { formatClock, parseClock } from "@/lib/minutes";
import styles from "./fields.module.css";

export function Panel({
  title,
  children,
  ...rest
}: { title: string; children: ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={styles.panel} {...rest}>
      <h2 className={styles.panelTitle}>{title}</h2>
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  hideLabel,
  children,
}: {
  label: string;
  hint?: string;
  /** Named for a screen reader but not drawn, where the value says what it is. */
  hideLabel?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={styles.field}>
      <span className={hideLabel ? "sr-only" : styles.label}>{label}</span>
      {children}
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  suggestions,
  type = "text",
  hideLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hideLabel?: boolean;
  /**
   * Passed to the input. `date`, `number` and `tel` are worth reaching for:
   * they buy a picker or the right keypad on every platform for nothing.
   */
  type?: "text" | "date" | "number" | "email" | "tel";
  /**
   * Offered, not enforced. A free-text field with a list of likely answers is
   * still free text — the church down the road is a real location even though
   * nobody has drawn it on the floor plan.
   */
  suggestions?: string[];
}) {
  const listId = useId();
  return (
    <Field label={label} hideLabel={hideLabel}>
      <input
        className={styles.input}
        type={type}
        value={value}
        placeholder={placeholder ?? ""}
        list={suggestions && suggestions.length > 0 ? listId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {suggestions && suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      )}
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  rows = 3,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  maxLength?: number;
}) {
  return (
    <Field label={label}>
      <textarea
        className={styles.textarea}
        rows={rows}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/**
 * What a typed number should commit to, or null to put the old one back.
 * Empty and out-of-range text is held rather than committed — clearing a box on
 * the way to a new figure must not land a 0.
 */
export function commitNumber(
  text: string,
  min?: number,
  max?: number,
): number | null {
  if (text.trim() === "") return null;
  const next = Number(text);
  if (Number.isNaN(next)) return null;
  if (min !== undefined && next < min) return null;
  if (max !== undefined && next > max) return null;
  return next;
}

/**
 * A number, typed the way a person types one: the box is theirs until they
 * leave it or press Enter. Half-typed text — an emptied box on the way to a new
 * figure — is held, never committed, so clearing "30" cannot land a 0 that
 * turns the block into a moment before the new number is in.
 */
export function NumberField({
  label,
  value,
  onChange,
  onClear,
  min,
  max,
  step = 1,
  suffix,
}: {
  label: string;
  /** Null is not entered yet, and shows empty. */
  value: number | null;
  onChange: (value: number) => void;
  /** Given, an emptied field goes back to not entered; without it, the value stays. */
  onClear?: () => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  const shown = (current: number | null) => (current === null ? "" : String(current));
  const [text, setText] = useState(() => shown(value));
  const id = useId();

  useEffect(() => {
    setText(shown(value));
  }, [value, id]);

  const commit = () => {
    if (onClear && text.trim() === "") {
      if (value !== null) onClear();
      return;
    }
    const next = commitNumber(text, min, max);
    if (next === null) {
      setText(shown(value));
      return;
    }
    if (next !== value) onChange(next);
  };

  return (
    <Field label={label}>
      <span className={styles.withSuffix}>
        <input
          className={styles.input}
          type="number"
          value={text}
          step={step}
          {...(min === undefined ? {} : { min })}
          {...(max === undefined ? {} : { max })}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
          }}
        />
        {suffix && <span className={styles.suffix}>{suffix}</span>}
      </span>
    </Field>
  );
}

/**
 * A clock time, typed the way a person types one. Invalid text is held and
 * marked rather than thrown away mid-keystroke.
 */
export function TimeField({
  label,
  value,
  onChange,
  onClear,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (min: number) => void;
  /** For a time there need not be: called when the box is left empty. */
  onClear?: () => void;
  hint?: string;
}) {
  const shown = value === null ? "" : formatClock(value);
  const [text, setText] = useState(shown);
  const [bad, setBad] = useState(false);
  const id = useId();

  useEffect(() => {
    setText(shown);
    setBad(false);
  }, [shown, id]);

  const commit = () => {
    if (text === shown) return setBad(false);
    if (onClear && text.trim() === "") return onClear();
    const parsed = parseClock(text);
    if (parsed === null) {
      setBad(true);
      return;
    }
    setBad(false);
    onChange(parsed);
  };

  return (
    <Field label={label} {...(hint === undefined ? {} : { hint })}>
      <input
        className={bad ? `${styles.input} ${styles.bad}` : styles.input}
        value={text}
        aria-invalid={bad}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
      />
    </Field>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Field label={label}>
      <select
        className={styles.input}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.check}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function ColourField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <input
        className={styles.colour}
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

export function Button({
  children,
  onClick,
  variant = "normal",
  disabled = false,
  title,
  ...rest
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: "normal" | "primary" | "quiet";
  disabled?: boolean;
  title?: string;
} & React.HTMLAttributes<HTMLButtonElement>) {
  const className = [styles.button, variant === "primary" ? styles.primary : "", variant === "quiet" ? styles.quiet : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={disabled}
      {...(title === undefined ? {} : { title })}
      {...rest}
    >
      {children}
    </button>
  );
}
