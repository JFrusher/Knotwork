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
import { LOOK_NAMES, LOOKS } from "@/lib/site/site";
import { OurStyle } from "./OurStyle";
import { OwnArtwork } from "./OwnArtwork";
import { useSwitch } from "@/lib/useSwitch";
import styles from "./DesignsGallery.module.css";

/** The gallery's shelves, in the order a couple comes to need them. */
export const SHELVES: { title: string; kinds: string[] }[] = [
  { title: "Before the day", kinds: ["save-the-date", "invitation", "household-invitation", "address-label"] },
  { title: "The order of service", kinds: ["order-of-service"] },
  { title: "On the table", kinds: ["place-card", "table-card", "table-menu"] },
  { title: "Finding a seat", kinds: ["escort-card", "seating-board", "finder", "floor-plan"] },
  { title: "For the caterers", kinds: ["service-dockets"] },
];

/** "Floor plan — the room to scale, A1": what it is, and the detail after it. */
const nameParts = (entry: GalleryTemplate) => entry.name.split(" — ") as [string, string];

/** A design to pick: as it was drawn, or in the couple's own style. */
type Tile = { entry: GalleryTemplate; ours: boolean };
const keyOf = ({ entry, ours }: Tile) => (ours ? `our ${entry.id}` : entry.id);
/** "Our style, A6 card": the detail, without the name of a look it is not in. */
const detailOf = ({ entry, ours }: Tile) => {
  const detail = nameParts(entry)[1];
  return ours ? `Our style, ${entry.layout ? detail.replace(`${LOOK_NAMES[entry.layout]}, `, "") : detail}` : detail;
};

/** Each design of a kind, then the kind once more in the couple's style: in its layout, where the kind is drawn in each. */
function tilesOf(kind: string, style: Style | null): Tile[] {
  const designs = GALLERY.filter((entry) => entry.kind === kind).sort((a, b) => LOOKS.indexOf(a.layout!) - LOOKS.indexOf(b.layout!));
  const tiles = designs.map((entry) => ({ entry, ours: false }));
  const own = designs.find((entry) => !entry.layout || entry.layout === style?.layout);
  return style && own && takesStyle(own) ? [...tiles, { entry: own, ours: true }] : tiles;
}

/**
 * Every design to start from, each drawn with this wedding's own names.
 * Picking one shows it large first. From there it opens as a piece of its own,
 * or restyles the piece on screen when it is another look for the same thing.
 *
 * The couple's own style is made here too, on a page of its own (`OurStyle`).
 */
export function DesignsGallery({ onClose, opensOn = "cards" }: { onClose: () => void; opensOn?: "cards" | "style" }) {
  const say = useSay();
  const ownArtwork = useSwitch("own-artwork");
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const items = useRef(new Map<string, HTMLButtonElement>());
  const doc = useKnotworkStore((s) => s.doc);
  const { fonts, room, pieces, pieceId, booklet, designId, card } = useStationery(
    useShallow((s) => ({
      fonts: s.fonts,
      room: s.room,
      pieces: s.pieces,
      pieceId: s.pieceId,
      booklet: s.booklet,
      designId: s.designId,
      card: s.card,
    })),
  );
  const { switchPiece, addFromGallery, applyGalleryTemplate } = useStationery.getState();
  const [showing, setShowing] = useState<"cards" | "style" | "own">(opensOn);
  // Kept here, so a look at the card designs loses none of it.
  const [picks, setPicks] = useState<Partial<Style>>({});
  const style = useMemo(() => cardStyle(doc), [doc]);
  const [picked, setChosen] = useState<Tile | null>(null);
  // Read afresh: a style changed or gone on another device changes, or takes, their own tile.
  const chosen = picked && tilesOf(picked.entry.kind, style).find((t) => t.ours === picked.ours && (t.ours || t.entry.id === picked.entry.id));

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (!picked) return;
    const item = items.current.get(keyOf(picked));
    dialog.current!.scrollTop = 0;
    back.current!.focus();
    // Back on the shelves, carry on from the design that was being looked at.
    return () => item?.focus();
  }, [picked]);

  const previews = useMemo(
    () =>
      new Map(
        SHELVES.flatMap((shelf) => shelf.kinds)
          .flatMap((kind) => tilesOf(kind, style))
          .map((tile) => [keyOf(tile), galleryPreview(tile.entry, doc, fonts, room, tile.ours ? style : null)]),
      ),
    [doc, fonts, room, style],
  );

  const current = pieces.find((p) => p.id === pieceId)!;
  /** The piece already in this look, the one on screen first. */
  const heldAs = ({ entry, ours }: Tile) => {
    // A piece in our style keeps the design it was made from, whatever layout it is drawn in: any of its kind.
    const held = (p: (typeof pieces)[number]) =>
      p.ours === ours && (ours ? GALLERY.some((g) => g.id === p.designId && g.kind === entry.kind) : p.designId === entry.id);
    return held(current) ? current : pieces.find(held);
  };

  const choose = (act: () => void) => {
    act();
    onClose();
  };

  const held = chosen && heldAs(chosen);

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
          {/* A booklet's pages, and a folded card's panels, are not one picture the right way up. */}
          {ownArtwork && !booklet && card.fold === "none" && (
            <button type="button" className={styles.button} aria-pressed={showing === "own"} onClick={() => setShowing("own")}>
              From Canva
            </button>
          )}
        </div>
        <button type="button" className={styles.button} onClick={onClose}>
          Close
        </button>
      </div>

      {showing === "style" && <OurStyle picks={picks} setPicks={setPicks} />}

      {showing === "own" && <OwnArtwork piece={current.name} onDone={onClose} />}

      {showing === "cards" && chosen && (
        <section className={styles.detail} aria-label={say(`${nameParts(chosen.entry)[0]} — ${detailOf(chosen)}`)}>
          <div className={styles.large} aria-hidden>
            <SheetPreview sheet={previews.get(keyOf(chosen))!} fonts={fonts} />
          </div>
          <div className={styles.about}>
            <button ref={back} type="button" className={styles.button} onClick={() => setChosen(null)}>
              ‹ All designs
            </button>
            <h3 className={styles.detailName}>{say(nameParts(chosen.entry)[0])}</h3>
            <p className={styles.sub}>{say(detailOf(chosen))}</p>
            <p className={styles.description}>
              {say(chosen.ours ? "In your colours and lettering, and changes when your style does." : chosen.entry.description)}
            </p>
            {held ? (
              <button type="button" className={styles.primary} onClick={() => choose(() => switchPiece(held.id))}>
                Open {held.name}
              </button>
            ) : (
              <button type="button" className={styles.primary} onClick={() => choose(() => addFromGallery(chosen.entry, chosen.ours))}>
                Add to your stationery
              </button>
            )}
            {canRestyle(chosen.entry, { designId, booklet }) && (
              <>
                <button type="button" className={styles.button} onClick={() => choose(() => applyGalleryTemplate(chosen.entry, chosen.ours))}>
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
      <div hidden={Boolean(chosen) || showing !== "cards"}>
        <p className={styles.intro}>
          Pick one to see it large, then make it yours: every font, colour, picture and position can be changed afterwards.
          Each is shown with your own names.
        </p>
        {SHELVES.map((shelf) => (
          <section key={shelf.title} aria-label={say(shelf.title)}>
            <h3 className={styles.group}>{say(shelf.title)}</h3>
            <ul className={styles.grid}>
              {shelf.kinds
                .flatMap((kind) => tilesOf(kind, style).map((tile, i, all) => ({ tile, first: i === 0 && all.length > 2 })))
                .map(({ tile, first }) => (
                  <li key={keyOf(tile)} className={first ? styles.first : undefined}>
                    <button
                      ref={(el) => {
                        if (el) items.current.set(keyOf(tile), el);
                      }}
                      type="button"
                      className={styles.item}
                      onClick={() => setChosen(tile)}
                    >
                      <span className={styles.preview} aria-hidden>
                        <SheetPreview sheet={previews.get(keyOf(tile))!} fonts={fonts} />
                      </span>
                      <span className={styles.name}>{say(nameParts(tile.entry)[0])}</span>{" "}
                      <span className={styles.sub}>{say(detailOf(tile))}</span>{" "}
                      {heldAs(tile) && <span className={styles.held}>In your stationery</span>}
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
