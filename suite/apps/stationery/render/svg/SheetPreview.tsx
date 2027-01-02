import { memo } from "react";
import type { LoadedFont } from "../../core/text/measure";
import type { Sheet } from "../../core/types";
import { ElementView } from "./ElementView";
import { GuidesLayer } from "./GuidesLayer";

interface SheetPreviewProps {
  sheet: Sheet;
  fonts: Map<string, LoadedFont>;
  className?: string;
}

/**
 * One imposed sheet, read-only, in millimetre user units.
 *
 * The viewBox is the page in millimetres, so nothing here converts anything.
 * Editing happens on CardCanvas, which draws a single card — a sheet of 150
 * guests is never the thing being dragged.
 */
// Memoised: the card beside it is dragged every frame, the sheet only when it has changed.
export const SheetPreview = memo(function SheetPreview({ sheet, fonts, className }: SheetPreviewProps) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${sheet.pageWidthMm} ${sheet.pageHeightMm}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Sheet ${sheet.index + 1}, ${sheet.cards.length} cards`}
    >
      <rect
        x={0}
        y={0}
        width={sheet.pageWidthMm}
        height={sheet.pageHeightMm}
        fill="#ffffff"
        stroke="var(--border)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {/* Every background first, as the PDF draws them. */}
      {sheet.cards.map(
        (card) =>
          card.scene.backgroundHex && (
            <rect
              key={card.artefactIndex}
              x={card.origin.x - card.bleedMm}
              y={card.origin.y - card.bleedMm}
              width={card.footprint.w + card.bleedMm * 2}
              height={card.footprint.h + card.bleedMm * 2}
              fill={card.scene.backgroundHex}
            />
          ),
      )}
      {sheet.cards.map((card) => (
        <g key={card.artefactIndex}>
          {card.scene.elements.map((el) => (
            <ElementView key={el.id} element={el} fonts={fonts} />
          ))}
        </g>
      ))}
      <GuidesLayer guides={sheet.guides} />
    </svg>
  );
});
