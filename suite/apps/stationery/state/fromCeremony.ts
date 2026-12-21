import type { Knotwork } from "@jfrusher/knotwork";
import { weddingGuestBlocks } from "@/lib/ceremony/guestCopy";
import { bookletRows, PAGE_COLUMN } from "../core/data/booklet";
import { makeResolveOptions } from "../core/template/resolve";
import { paginateService, typesetService } from "../core/template/service";
import type { LoadedFont } from "../core/text/measure";
import { BOOKLET_COLUMNS, bookletFacts } from "./weddingFacts";
import type { ServiceBlock, ServiceElement, Template } from "../core/types";

/**
 * A booklet's pages, from the wedding: the cover, as many inside pages as the
 * order of service takes in its box, set in the faces loaded, and the back.
 */
export function bookletData(doc: Knotwork, template: Template, fonts: Map<string, LoadedFont>) {
  const service = weddingGuestBlocks(doc);
  const inside = insidePages(template, service, fonts);
  const { rows, rowIds } = bookletRows(bookletFacts(doc), inside);
  // Which design a page is and which of the service it carries are for the engine; its number is the couple's.
  return { headers: [...BOOKLET_COLUMNS, PAGE_COLUMN], rows, rowIds, service, blankPages: rows.length - 2 - inside };
}

/** The most inside pages any order of service on the design takes; none without one. */
function insidePages(template: Template, service: ServiceBlock[], fonts: Map<string, LoadedFont>): number {
  const measure = makeResolveOptions(fonts).measure!;
  const boxes = template.elements.filter((el): el is ServiceElement => el.kind === "service");
  return Math.max(0, ...boxes.map((el) => paginateService(typesetService(service, el, measure).lines, el.h).length));
}
