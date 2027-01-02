import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { artworkPixels, CANVA_URL, fitsCard } from "@/lib/design/canva";
import { reportError } from "@/lib/sentry/report";
import { readImageFile, saveImage, toSource } from "../state/imageStore";
import { useStationery } from "../state/store";
import styles from "./DesignsGallery.module.css";

/** Draw the card elsewhere, drop the picture here, and the names print over it. */
export function OwnArtwork({ piece, onDone }: { piece: string; onDone: () => void }) {
  const { card, addImage, setArtwork } = useStationery(
    useShallow((s) => ({ card: s.card, addImage: s.addImage, setArtwork: s.setArtwork })),
  );
  const [error, setError] = useState<string | null>(null);
  const size = artworkPixels(card);

  async function use(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const picture = await readImageFile(file);
      if (!fitsCard({ w: picture.naturalW, h: picture.naturalH }, card)) {
        setError(`That picture is ${picture.naturalW} × ${picture.naturalH} px, not the shape of this card. Make it ${size.w} × ${size.h} px.`);
        return;
      }
      await saveImage(picture);
      addImage(toSource(picture), picture.name);
      setArtwork(picture.id);
      onDone();
    } catch (e) {
      reportError(e, "uploading artwork");
      setError(e instanceof Error ? e.message : "That image could not be read.");
    }
  }

  return (
    <div className={styles.own}>
      <p className={styles.description}>
        Draw the background of {piece} in Canva, or anything else. Knotwork prints the names and details over it. No
        guest names leave Knotwork.
      </p>
      <ol className={styles.steps}>
        <li>
          Make a design <strong>{size.w} × {size.h} px</strong>, leaving room for the words.{" "}
          <a href={CANVA_URL} target="_blank" rel="noreferrer">
            Open Canva
          </a>
        </li>
        <li>In Canva: Share, Download, PNG.</li>
        <li>Bring it here.</li>
      </ol>
      <label
        className={styles.drop}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void use(e.dataTransfer.files[0]);
        }}
      >
        Drop the PNG here, or choose a file
        <input
          type="file"
          accept="image/png,image/jpeg"
          className={styles.file}
          onChange={(e) => {
            void use(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && (
        <p role="alert" className={styles.description}>
          {error}
        </p>
      )}
    </div>
  );
}
