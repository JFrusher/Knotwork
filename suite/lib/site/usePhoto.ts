import { useEffect, useState } from "react";
import { syncAssets } from "@/lib/documents/assets";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { photoBytes } from "./photo";

/** The cover photo as an address this browser can draw. `missing` once it has been looked for here and on the account. */
export function usePhoto(id: string | null): { url: string | null; missing: boolean } {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [found, setFound] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    let url: string | null = null;
    void (async () => {
      let bytes = await photoBytes(id);
      if (!bytes && weddingId) {
        await syncAssets(weddingId);
        bytes = await photoBytes(id);
      }
      if (!live) return;
      url = bytes ? URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })) : null;
      setFound({ id, url });
    })().catch((cause: unknown) => {
      reportError(cause, "reading the cover photo");
      if (live) setFound({ id, url: null });
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, weddingId]);
  const mine = id && found?.id === id ? found : null;
  return { url: mine?.url ?? null, missing: mine !== null && mine.url === null };
}
