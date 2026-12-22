import type { CSSProperties, ReactNode } from "react";
import type { Palette } from "@/lib/style/kit";
import styles from "./OurStyle.module.css";

export const Choice = ({ on, pick, children }: { on: boolean; pick: () => void; children: ReactNode }) => (
  <button type="button" className={styles.choice} aria-pressed={on} onClick={pick}>
    {children}
  </button>
);

export const Swatch = ({ palette }: { palette: Pick<Palette, "ground" | "line" | "accent"> }) => (
  <span aria-hidden className={styles.swatch}>
    {[palette.ground, palette.line, palette.accent].map((colour, i) => (
      <span key={i} style={{ background: colour } as CSSProperties} />
    ))}
  </span>
);
