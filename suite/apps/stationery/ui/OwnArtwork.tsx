import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { artworkPixels, CANVA_URL, fitsCard, sharpEnough, withBleed } from "@/lib/design/canva";
import { uploadAsset } from "@/lib/documents/assets";
import { reportError } from "@/lib/sentry/report";
import { readImageFile, saveImage, toSource } from "../state/imageStore";
import { useStationery } from "../state/store";
import { imageAssetId } from "../state/syncAssets";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import styles from "./DesignsGallery.module.css";

/** Draw the card elsewhere, drop the picture here, and the names print over it. */
export function OwnArtwork({ piece, onDone }: { piece: string; onDone: () => void }) {
  const { card, addImage, setArtwork } = useStationery(
    useShallow((s) => ({ card: s.card, addImage: s.addImage, setArtwork: s.setArtwork })),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = withBleed(card);
  const size = artworkPixels(box);

  async function use(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    // The card the picture was checked against: the dialog can be closed, and another opened, while it uploads.
    const { pieceId } = useStationery.getState();
    try {
      const picture = await readImageFile(file);
      const pixels = { w: picture.naturalW, h: picture.naturalH };
      const wrong = !fitsCard(pixels, box) ? "not the shape of this card" : !sharpEnough(pixels, box) ? "too small to print sharply" : null;
      if (wrong) {
        setError(`That picture is ${pixels.w} × ${pixels.h} px, ${wrong}. Make it ${size.w} × ${size.h} px.`);
        return;
      }
      await saveImage(picture);
      // On the account before the wedding names it, so a partner's device never looks for a picture that is not there yet.
      const { weddingId } = useKnotworkStore.getState();
      if (weddingId) await uploadAsset(weddingId, imageAssetId(picture.id), picture.data);
      if (useStationery.getState().pieceId !== pieceId) return;
      addImage(toSource(picture), picture.name);
      setArtwork(picture.id);
      onDone();
    } catch (e) {
      reportError(e, "uploading artwork");
      setError(e instanceof Error ? e.message : "That image could not be read.");
    } finally {
      setBusy(false);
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
          disabled={busy}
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
