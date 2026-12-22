"use client";

import { useSay } from "@/lib/words/useWords";
import { useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { canRestyle, GALLERY, type GalleryTemplate } from "../core/data/gallery";
import { SheetPreview } from "../render/svg/SheetPreview";
import { galleryPreview } from "../state/galleryPreview";
import { useStationery } from "../state/store";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { cardStyle, takesStyle } from "../state/ourStyle";
import type { Style } from "@/lib/style/style";
import { OurStyle } from "./OurStyle";
import styles from "./DesignsGallery.module.css";

/** The gallery's shelves, in the order a couple comes to need them. */
export const SHELVES: { title: string; kinds: string[] }[] = [
  { title: "Before the day", kinds: ["save-the-date", "invitation", "household-invitation"] },
  { title: "The order of service", kinds: ["order-of-service"] },
  { title: "On the table", kinds: ["place-card", "table-card", "table-menu"] },
  { title: "Finding a seat", kinds: ["escort-card", "seating-board", "finder", "floor-plan"] },
  { title: "For the caterers", kinds: ["service-dockets"] },
];

/** "Floor plan — the room to scale, A1": what it is, and the detail after it. */
const nameParts = (entry: GalleryTemplate) => entry.name.split(" — ") as [string, string];

/**
 * Every design to start from, each drawn with this wedding's own names.
 * Picking one shows it large first. From there it opens as a piece of its own,
 * or restyles the piece on screen when it is another look for the same thing.
 *
 * The couple's own style is made here too, on a page of its own (`OurStyle`).
 */
export function DesignsGallery({ onClose, opensOn = "cards" }: { onClose: () => void; opensOn?: "cards" | "style" }) {
  const say = useSay();
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const items = useRef(new Map<string, HTMLButtonElement>());
  const doc = useKnotworkStore((s) => s.doc);
  const { fonts, room, pieces, pieceId, booklet, designId } = useStationery(
    useShallow((s) => ({
      fonts: s.fonts,
      room: s.room,
      pieces: s.pieces,
      pieceId: s.pieceId,
      booklet: s.booklet,
      designId: s.designId,
    })),
  );
  const { switchPiece, addFromGallery, applyGalleryTemplate } = useStationery.getState();
  const [showing, setShowing] = useState(opensOn);
  // Kept here, so a look at the card designs loses none of it.
  const [picks, setPicks] = useState<Partial<Style>>({});
  const style = useMemo(() => cardStyle(doc), [doc]);
  // A couple with a style mostly want the next card in it.
  const [asDesigned, setAsDesigned] = useState(false);
  const [chosen, setChosen] = useState<GalleryTemplate | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (!chosen) return;
    const item = items.current.get(chosen.id);
    dialog.current!.scrollTop = 0;
    back.current!.focus();
    // Back on the shelves, carry on from the design that was being looked at.
    return () => item?.focus();
  }, [chosen]);

  const previews = useMemo(
    () => new Map(GALLERY.map((entry) => [entry.id, galleryPreview(entry, doc, fonts, room)])),
    [doc, fonts, room],
  );

  const current = pieces.find((p) => p.id === pieceId)!;
  /** The piece already in this look, the one on screen first. */
  const heldAs = (entry: GalleryTemplate) =>
    current.designId === entry.id ? current : pieces.find((p) => p.designId === entry.id);

  const choose = (act: () => void) => {
    act();
    onClose();
  };

  const held = chosen && heldAs(chosen);
  // One they have already opens as it is; only a new or restyled one is a choice.
  const making = chosen && (!held || canRestyle(chosen, { designId, booklet }));
  const ours = (making ? !asDesigned : held?.ours) && style !== null && chosen !== null && takesStyle(chosen);
  const large = chosen && ours && galleryPreview(chosen, doc, fonts, room, style);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="designs-title" onClose={onClose}>
      <div className={styles.head}>
        <h2 id="designs-title" className={styles.title}>
          Designs
        </h2>
        <div className={styles.pages} role="group" aria-label="Show">
          <button type="button" className={styles.button} aria-pressed={showing === "cards"} onClick={() => setShowing("cards")}>
            Card designs
          </button>
          <button type="button" className={styles.button} aria-pressed={showing === "style"} onClick={() => setShowing("style")}>
            Our style
          </button>
        </div>
        <button type="button" className={styles.button} onClick={onClose}>
          Close
        </button>
      </div>

      {showing === "style" && <OurStyle picks={picks} setPicks={setPicks} />}

      {showing === "cards" && chosen && (
        <section className={styles.detail} aria-label={say(chosen.name)}>
          <div className={styles.large} aria-hidden>
            <SheetPreview sheet={large || previews.get(chosen.id)!} fonts={fonts} />
          </div>
          <div className={styles.about}>
            <button ref={back} type="button" className={styles.button} onClick={() => setChosen(null)}>
              ‹ All designs
            </button>
            <h3 className={styles.detailName}>{say(nameParts(chosen)[0])}</h3>
            <p className={styles.sub}>{say(nameParts(chosen)[1])}</p>
            <p className={styles.description}>{say(chosen.description)}</p>
            {style && making && takesStyle(chosen) && (
              <div className={styles.pages} role="group" aria-label="Make it">
                <button type="button" className={styles.button} aria-pressed={ours} onClick={() => setAsDesigned(false)}>
                  In our style
                </button>
                <button type="button" className={styles.button} aria-pressed={!ours} onClick={() => setAsDesigned(true)}>
                  As designed
                </button>
              </div>
            )}
            {held ? (
              <button type="button" className={styles.primary} onClick={() => choose(() => switchPiece(held.id))}>
                Open {held.name}
              </button>
            ) : (
              <button type="button" className={styles.primary} onClick={() => choose(() => addFromGallery(chosen, ours))}>
                Add to your stationery
              </button>
            )}
            {canRestyle(chosen, { designId, booklet }) && (
              <>
                <button type="button" className={styles.button} onClick={() => choose(() => applyGalleryTemplate(chosen, ours))}>
                  Restyle {current.name}
                </button>
                <p className={styles.description}>
                  Restyle replaces the design of {current.name}, with any changes you made to it. Undo brings it back.
                </p>
              </>
            )}
          </div>
        </section>
      )}

      {/* Kept while one is shown large, so going back lands where it was. */}
      <div hidden={chosen !== null || showing === "style"}>
        <p className={styles.intro}>
          Pick one to see it large, then make it yours: every font, colour, picture and position can be changed afterwards.
          Each is shown with your own names.
        </p>
        {SHELVES.map((shelf) => (
          <section key={shelf.title} aria-label={say(shelf.title)}>
            <h3 className={styles.group}>{say(shelf.title)}</h3>
            <ul className={styles.grid}>
              {shelf.kinds
                .flatMap((kind) => GALLERY.filter((entry) => entry.kind === kind))
                .map((entry) => (
                  <li key={entry.id}>
                    <button
                      ref={(el) => {
                        if (el) items.current.set(entry.id, el);
                      }}
                      type="button"
                      className={styles.item}
                      onClick={() => setChosen(entry)}
                    >
                      <span className={styles.preview} aria-hidden>
                        <SheetPreview sheet={previews.get(entry.id)!} fonts={fonts} />
                      </span>
                      <span className={styles.name}>{say(nameParts(entry)[0])}</span>{" "}
                      <span className={styles.sub}>{say(nameParts(entry)[1])}</span>{" "}
                      {heldAs(entry) && <span className={styles.held}>In your stationery</span>}
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  );
}
