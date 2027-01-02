import type { Knotwork } from "@jfrusher/knotwork";
import { planFrom } from "@/apps/seating/store/plan";
import { layoutFloorPlan } from "@/apps/seating/utils/floorPlanSvg";
import { deriveSizeUnits, getTableGeometry, type TableShapeSource } from "@/apps/seating/utils/seatPositions";
import { getTableType } from "@/apps/seating/utils/tableTypes";
import { formatDimensions } from "@/apps/seating/utils/units";
import { readTableSetups } from "@/lib/model/slices";
import { inOurColours } from "@/lib/tables/colours";
import { getWallSegments } from "@/lib/seating/walls";
import type { VenueSheet, VenueTable } from "@/lib/tables/sheet";

/** A table drawn in real centimetres, whether or not anyone typed its size. */
export const inCentimetres = (table: TableShapeSource, pixelsPerCm: number) =>
  getTableGeometry({ ...table, sizeUnits: table.sizeUnits ?? deriveSizeUnits(table, pixelsPerCm) }, 1);

/**
 * All the venue is sent, in centimetres: the room, every table in it, and how
 * each is laid. Built without the guest list, so no name can reach the page.
 */
export function venueSheet(doc: Knotwork): VenueSheet {
  const seating = planFrom({ guests: {}, seating: doc.seating }, doc.event);
  const plan = layoutFloorPlan(seating);
  const { setups } = readTableSetups(doc);
  const cm = (px: number) => px / plan.scale;
  const tables = plan.geoms
    .map(({ t }): VenueTable => ({
      id: t.id,
      label: t.label,
      kind: getTableType(t.type).label,
      size: formatDimensions(t.sizeUnits ?? deriveSizeUnits(t, plan.scale), seating.settings.unitSystem),
      x: cm(t.x),
      y: cm(t.y),
      turn: t.rotation || 0,
      shape: inCentimetres(t, plan.scale),
      setupId: setups.find((setup) => setup.tableIds.includes(t.id))?.id ?? null,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { numeric: true }));
  return {
    couple: doc.event.coupleNames,
    venue: doc.event.venueName,
    date: doc.event.date,
    room: {
      x: cm(plan.minX),
      y: cm(plan.minY),
      width: cm(plan.width),
      height: cm(plan.height),
      walls: plan.spaces.flatMap(getWallSegments).map((wall) => ({ x1: cm(wall.x1), y1: cm(wall.y1), x2: cm(wall.x2), y2: cm(wall.y2) })),
      zones: plan.zones.map((zone) => ({ label: zone.label, x: cm(zone.x), y: cm(zone.y), width: cm(zone.width), height: cm(zone.height) })),
      pillars: plan.pillars.map((pillar) => ({ x: cm(pillar.x), y: cm(pillar.y), radius: pillar.radiusUnits })),
    },
    tables,
    setups: setups.map((setup) => inOurColours(setup, doc.style)),
  };
}
