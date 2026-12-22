"use client";

import { useEffect, useState } from "react";
import { SiteReply } from "@/components/rsvp/RsvpPage";
import { SeatFinder } from "@/components/share/FindMySeat";
import { reportError, reportProblem } from "@/lib/sentry/report";
import { importShareKey, unseal, unsealBytes } from "@/lib/share/crypto";
import { useLinkHash } from "@/lib/share/useLinkHash";
import { siteSchema, type SiteSnapshot } from "@/lib/site/snapshot";
import { SitePage, SiteReplySheet, SiteSeatsSheet } from "./SitePage";

type Sealed = { ciphertext: string; iv: string };

const NOT_LIVE = "This link is not live. Ask whoever sent it for a new one.";

/** What a guest's link to the couple's website opens: the page, unsealed here with the key after the `#`, then its photo. */
export function GuestSite({ token }: { token: string }) {
  const hash = useLinkHash();
  const key = hash?.key ?? null;
  const [site, setSite] = useState<SiteSnapshot | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return;
    let live = true;
    let drawn: string | null = null;
    const read = async (path: string) => {
      const response = await fetch(`/api/site/${token}${path}`);
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`website: ${response.status}`);
      return (await response.json()) as Sealed & { hasPhoto?: boolean };
    };
    void (async () => {
      let hasPhoto = false;
      try {
        const sealed = await read("");
        if (!sealed) {
          reportProblem("website link not live");
          if (live) setProblem(NOT_LIVE);
          return;
        }
        const opened = siteSchema.parse(await unseal(await importShareKey(key), sealed));
        if (!live) return;
        setSite(opened);
        setProblem(null);
        hasPhoto = sealed.hasPhoto === true;
      } catch (cause) {
        reportError(cause, "opening a wedding website");
        if (live) setProblem("This page could not be opened. Check that you have the whole link, then reload the page.");
        return;
      }
      if (!hasPhoto) return;
      try {
        const sealed = await read("/photo");
        if (!sealed) return;
        const bytes = await unsealBytes(await importShareKey(key), sealed);
        if (!live) return;
        drawn = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
        setPhoto(drawn);
      } catch (cause) {
        // The page without its photo still tells a guest everything they came for.
        reportError(cause, "opening a wedding website's photo");
      }
    })();
    return () => {
      live = false;
      if (drawn) URL.revokeObjectURL(drawn);
    };
  }, [token, key]);

  const wrong = hash && !key ? "This link is missing the part after the # that unlocks it. Copy the whole link." : problem;
  if (wrong) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="mb-3 text-2xl">Not this link</h1>
        <p className="text-slate">{wrong}</p>
      </main>
    );
  }
  if (!site || !hash) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-slate">Opening…</p>
      </main>
    );
  }
  return (
    <main>
      <SitePage
        view={site}
        photo={photo}
        reply={
          site.reply ? (
            <SiteReplySheet>
              <SiteReply token={site.reply.token} linkKey={site.reply.key} household={hash.household} person={hash.person} />
            </SiteReplySheet>
          ) : null
        }
        seats={
          site.seats ? (
            <SiteSeatsSheet>
              <SeatFinder token={site.seats.token} linkKey={site.seats.key} embedded />
            </SiteSeatsSheet>
          ) : null
        }
      />
    </main>
  );
}
