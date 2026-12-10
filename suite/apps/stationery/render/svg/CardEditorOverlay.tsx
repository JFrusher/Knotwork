import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useStationery } from "../../state/store";
import type { CardElement, Rect } from "../../core/types";
import styles from "./CardEditorOverlay.module.css";

interface Props {
  element: CardElement;
  /** The box as it is now, mid-drag included, in card millimetres. */
  box: Rect;
  svgRef: RefObject<SVGSVGElement | null>;
  stageRef: RefObject<HTMLDivElement | null>;
  /** Changes whenever the card moves on screen without the box changing. */
  layoutKey: string;
  editing: boolean;
  onEditing: (editing: boolean) => void;
}

const BAR_HEIGHT_PX = 40;
const MIN_PT = 4;

/**
 * What a person reaches for when they click words on the card: a bar over the
 * selection for size, alignment and colour, and a box under it to retype the
 * words. Both are HTML laid over the SVG, so they stay a readable size at any zoom.
 *
 * The text box edits the element's own template, so `{{First Name}}` stays a
 * field for every card; the chips insert one where the caret is.
 */
export function CardEditorOverlay({ element, box, svgRef, stageRef, layoutKey, editing, onEditing }: Props) {
  const { updateElement, duplicateElement, removeElement } = useStationery.getState();
  const headers = useStationery((s) => s.headers);
  const [at, setAt] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const isText = element.kind === "text";

  useLayoutEffect(() => {
    const ctm = svgRef.current?.getScreenCTM();
    const stage = stageRef.current?.getBoundingClientRect();
    if (!ctm || !stage) return;
    setAt({
      left: ctm.a * box.x + ctm.e - stage.left,
      top: ctm.d * box.y + ctm.f - stage.top,
      width: ctm.a * box.w,
      height: ctm.d * box.h,
    });
  }, [box.x, box.y, box.w, box.h, layoutKey, svgRef, stageRef]);

  // Enter on a selected text element starts typing, the way it does in any editor.
  useEffect(() => {
    if (!isText || editing) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = e.target instanceof HTMLElement ? e.target.tagName : "";
      if (e.key !== "Enter" || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "SUMMARY"].includes(tag)) return;
      e.preventDefault();
      onEditing(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isText, editing, onEditing]);

  useEffect(() => {
    if (editing) field.current?.select();
  }, [editing]);

  if (!at) return null;
  const above = at.top >= BAR_HEIGHT_PX + 8;
  const barTop = above ? at.top - BAR_HEIGHT_PX - 6 : at.top + at.height + 6;
  const patch = (p: Partial<CardElement>) => updateElement(element.id, p);

  const insert = (token: string) => {
    if (element.kind !== "text") return;
    const el = field.current;
    const from = el?.selectionStart ?? element.template.length;
    const to = el?.selectionEnd ?? from;
    patch({ template: element.template.slice(0, from) + token + element.template.slice(to) });
    el?.focus();
  };

  return (
    <>
      {!editing && (
        <div className={styles.bar} style={{ left: Math.max(0, at.left), top: barTop }} role="toolbar" aria-label="Selected element">
          {element.kind === "text" && (
            <>
              <button type="button" aria-label="Smaller text" onClick={() => patch({ fontSizePt: Math.max(MIN_PT, element.fontSizePt - 1) })}>
                A−
              </button>
              <span className={styles.size}>{Math.round(element.fontSizePt * 10) / 10}pt</span>
              <button type="button" aria-label="Larger text" onClick={() => patch({ fontSizePt: element.fontSizePt + 1 })}>
                A+
              </button>
              <i className={styles.sep} />
              {(["left", "center", "right"] as const).map((align) => (
                <button
                  key={align}
                  type="button"
                  aria-label={`Align ${align}`}
                  aria-pressed={element.align === align}
                  onClick={() => patch({ align })}
                >
                  {align === "left" ? "⇤" : align === "center" ? "↔" : "⇥"}
                </button>
              ))}
              <input
                type="color"
                aria-label="Ink colour"
                value={element.colorHex}
                onChange={(e) => patch({ colorHex: e.target.value })}
              />
              <i className={styles.sep} />
              <button type="button" onClick={() => onEditing(true)} title="Edit the words (Enter)">
                Edit text
              </button>
              <i className={styles.sep} />
            </>
          )}
          <button type="button" aria-label="Duplicate" title="Duplicate" onClick={() => duplicateElement(element.id)}>
            ⧉
          </button>
          <button type="button" aria-label="Delete" title="Delete" onClick={() => removeElement(element.id)}>
            ✕
          </button>
        </div>
      )}

      {editing && element.kind === "text" && (
        <div
          className={styles.editor}
          style={{ left: Math.max(0, at.left), top: at.top + at.height + 6 }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) onEditing(false);
          }}
        >
          <textarea
            ref={field}
            aria-label="Words on the card"
            rows={2}
            autoFocus
            value={element.template}
            onChange={(e) => patch({ template: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
                e.preventDefault();
                e.stopPropagation();
                onEditing(false);
              }
            }}
          />
          {headers.length > 0 && (
            <div className={styles.fields}>
              <span>Insert a field</span>
              {headers.map((h) => (
                <button key={h} type="button" onClick={() => insert(`{{${h}}}`)}>
                  {h}
                </button>
              ))}
            </div>
          )}
          <button type="button" className={styles.done} onClick={() => onEditing(false)}>
            Done
          </button>
        </div>
      )}
    </>
  );
}
