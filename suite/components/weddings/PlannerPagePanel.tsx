"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, Check, TextArea, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { NEW_PAGE, photoFrom, type Page } from "@/lib/planner/page";
import { liveOrigin } from "@/lib/moved";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";

interface Kept {
  account: string;
  slug: string;
  published: boolean;
  page: Page;
  photos: Array<{ id: string; image: string; alt: string }>;
}

/** Where a planner fills in their public page. */
export function PlannerPagePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [locked, setLocked] = useState(false);
  return (
    <SlideOver open={open} onClose={onClose} labelledBy="planner-page-title" locked={locked}>
      {open ? <PageForm onClose={onClose} onLock={setLocked} /> : null}
    </SlideOver>
  );
}

function PageForm({ onClose, onLock }: { onClose: () => void; onLock: (locked: boolean) => void }) {
  /** Undefined until read: saving before then would overwrite what is kept. */
  const [kept, setKept] = useState<Kept>();
  const [slug, setSlug] = useState("");
  const [published, setPublished] = useState(false);
  const [page, setPage] = useState<Page>(NEW_PAGE);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const dirty = kept !== undefined && (slug !== kept.slug || published !== kept.published || page !== kept.page);
  useEffect(() => {
    onLock(dirty || busy);
    return () => onLock(false);
  }, [dirty, busy, onLock]);
  useWarnBeforeLeaving(dirty);

  const read = useCallback(async (): Promise<Kept> => {
    const response = await fetch("/api/planner/page");
    const body = (await response.json().catch(() => null)) as (Kept & { error?: string }) | null;
    if (!response.ok || !body?.page) throw new Error(body?.error ?? "Your page could not be loaded.");
    return body;
  }, []);

  useEffect(() => {
    void read().then(
      (body) => {
        setKept(body);
        setSlug(body.slug);
        setPublished(body.published);
        setPage(body.page);
      },
      (cause: Error) => setProblem(cause.message),
    );
  }, [read]);

  async function send(method: "PUT" | "POST" | "DELETE", body: object): Promise<boolean> {
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/page", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ account: kept!.account, ...body }) }).catch(() => null);
    if (!response?.ok) setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
    setBusy(false);
    return Boolean(response?.ok);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (await send("PUT", { slug, published, page })) setKept({ ...kept!, slug, published, page });
  }

  /** Photos save at once, and leave what is typed above as it is. */
  async function photos(method: "POST" | "DELETE", body: object) {
    if (!(await send(method, body))) return;
    setAlt("");
    await read().then(
      (fresh) => setKept((was) => ({ ...was!, photos: fresh.photos })),
      (cause: Error) => setProblem(cause.message),
    );
  }

  async function addPhoto(file: File) {
    try {
      await photos("POST", { image: await photoFrom(file), alt });
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const offer = (at: number, next: Page["offers"][number]) => setPage({ ...page, offers: page.offers.map((o, i) => (i === at ? next : o)) });
  const review = (at: number, next: Page["reviews"][number]) => setPage({ ...page, reviews: page.reviews.map((r, i) => (i === at ? next : r)) });

  return (
    <div className="space-y-4 p-4 text-sm text-charcoal">
      <div className="flex items-center justify-between">
        <h2 id="planner-page-title" className="font-display text-xl">Your planner page</h2>
        <Button icon={X} title="Close" onClick={onClose} disabled={dirty || busy}>
          <span className="sr-only">Close</span>
        </Button>
      </div>
      <p>Your name, logo and contact details come from “Your name and logo”. Fill that in first.</p>
      <form onSubmit={(event) => void save(event)} className="space-y-3">
        {/* Shut until the kept page arrives, which would replace what was typed. */}
        <fieldset disabled={!kept} className="space-y-3">
        <TextField label="Page address (after /p/)" value={slug} onChange={(v) => setSlug(v.toLowerCase())} />
        <TextArea label="About you" value={page.about} onChange={(about) => setPage({ ...page, about })} />
        <fieldset className="space-y-2">
          <legend className="font-medium">What you offer</legend>
          {page.offers.map((item, at) => (
            <div key={at} className="flex items-end gap-2">
              <TextField label={`Offer ${at + 1}`} value={item.title} onChange={(title) => offer(at, { ...item, title })} />
              <TextField label={`Price ${at + 1}`} value={item.price} onChange={(price) => offer(at, { ...item, price })} />
              <Button icon={X} title={`Remove offer ${at + 1}`} onClick={() => setPage({ ...page, offers: page.offers.filter((_, i) => i !== at) })}>
                <span className="sr-only">Remove offer {at + 1}</span>
              </Button>
            </div>
          ))}
          <Button disabled={page.offers.length >= 8} onClick={() => setPage({ ...page, offers: [...page.offers, { title: "", price: "" }] })}>
            Add an offer
          </Button>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="font-medium">What couples said (only words they gave you)</legend>
          {page.reviews.map((item, at) => (
            <div key={at} className="space-y-1">
              <TextArea label={`Review ${at + 1}`} value={item.quote} onChange={(quote) => review(at, { ...item, quote })} />
              <TextField label={`Who said review ${at + 1}`} value={item.who} onChange={(who) => review(at, { ...item, who })} />
              <Button tone="danger" onClick={() => setPage({ ...page, reviews: page.reviews.filter((_, i) => i !== at) })}>
                Remove review {at + 1}
              </Button>
            </div>
          ))}
          <Button disabled={page.reviews.length >= 8} onClick={() => setPage({ ...page, reviews: [...page.reviews, { quote: "", who: "" }] })}>
            Add a review
          </Button>
        </fieldset>
        <Check label="Show my page to the public" checked={published} onChange={setPublished} />
        <button type="submit" disabled={busy || !dirty} className="rounded border border-gold bg-gold/15 px-3 py-1.5 disabled:opacity-40">
          {dirty ? "Save page" : "Saved"}
        </button>
        </fieldset>
      </form>
      {kept?.published ? (
        <p>
          Live at{" "}
          <a href={`/p/${kept.slug}`} target="_blank" rel="noreferrer" className="break-all underline">
            {`${liveOrigin()}/p/${kept.slug}`}
          </a>
        </p>
      ) : null}
      <fieldset className="space-y-2">
        <legend className="font-medium">Photos (up to six)</legend>
        {kept?.photos.map((photo) => (
          <div key={photo.id} className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.image} alt={photo.alt} className="h-16 rounded" />
            <Button tone="danger" disabled={busy} onClick={() => void photos("DELETE", { kind: "photo", id: photo.id })}>
              Remove photo of {photo.alt}
            </Button>
          </div>
        ))}
        <TextField label="What the next photo shows" value={alt} onChange={setAlt} />
        <label className="block">
          <span className="mb-1 block text-xs text-slate">Add a photo (say what it shows first)</span>
          <input
            type="file"
            accept="image/*"
            disabled={!kept || busy || !alt.trim() || kept.photos.length >= 6}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void addPhoto(file);
            }}
          />
        </label>
      </fieldset>
      {problem ? <p role="alert" className="text-danger">{problem}</p> : null}
    </div>
  );
}
