"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { wrapped } from "@/lib/wrapped/wrapped";
import { drawSlide, drawSummary, SHAPES, type Shape } from "@/lib/wrapped/draw";
import { liveHost } from "@/lib/moved";
import { reportError } from "@/lib/sentry/report";

const BUTTON = "inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25";

/**
 * The wedding as pictures made to be posted: big numbers from the couple's own
 * document, drawn on this device. Nothing is uploaded, and the couple's names
 * and date are on the pictures only when they tick the box.
 */
export function WrappedPage() {
  const doc = useKnotworkStore((s) => s.doc);
  const status = useKnotworkStore((s) => s.status);
  const [names, setNames] = useState(false);
  const [shape, setShape] = useState<Shape>("story");
  const [problem, setProblem] = useState("");
  const slides = useMemo(() => wrapped(doc, names), [doc, names]);
  // Four of the personal figures and then the rest, so neither crowds the other out of the eight.
  const counted = useMemo(() => {
    const all = slides.filter((s) => s.short !== "");
    return [...all.filter((s) => s.personal).slice(0, 4), ...all.filter((s) => !s.personal)].slice(0, 8);
  }, [slides]);
  const canvases = useRef<Array<HTMLCanvasElement | null>>([]);
  const summary = useRef<HTMLCanvasElement | null>(null);
  const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function";

  useEffect(() => {
    if (status !== "ready") return;
    let live = true;
    // The variable lists the face and a metrics-matched fallback face; loading the fallback one fails, so use the first alone.
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-marcellus").split(",")[0].trim();
    document.fonts
      .load(`100px ${family}`)
      .then(() => {
        if (!live) return;
        const host = liveHost();
        slides.forEach((slide, i) => drawSlide(canvases.current[i]!, slide, i, family, host));
        drawSummary(summary.current!, counted, slides[0].line, shape, family, host);
      })
      .catch((e: unknown) => {
        reportError(e, "drawing Wrapped");
        setProblem(`The pictures could not be drawn: ${e instanceof Error ? e.message : String(e)}`);
      });
    return () => {
      live = false;
    };
  }, [slides, counted, shape, status]);

  async function send(canvas: HTMLCanvasElement, name: string) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!blob) throw new Error("The picture could not be made");
    const file = new File([blob], name, { type: "image/png" });
    if (canShare && navigator.canShare({ files: [file] })) {
      // A closed share sheet rejects with AbortError: not a failure.
      await navigator.share({ files: [file] }).catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === "AbortError")) throw e;
      });
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    // Revoked later: Firefox and Safari start the download after the click returns.
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }

  const go = (canvas: HTMLCanvasElement, name: string) => {
    setProblem("");
    send(canvas, name).catch((e: unknown) => {
      reportError(e, "saving a Wrapped picture");
      setProblem(`That picture could not be ${canShare ? "shared" : "saved"}: ${e instanceof Error ? e.message : String(e)}`);
    });
  };

  if (status !== "ready") return <div className="mt-10 h-40 animate-pulse rounded-lg bg-stone" />;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl text-charcoal">Your wedding, wrapped</h1>
      <p className="mt-2 max-w-prose text-slate">
        Made from your own wedding, on this device. Only counts: no guest is named. Save a picture or share it straight to your story.
      </p>
      <p className="mt-3 max-w-prose text-slate">Posting it on Instagram? Tag @Jacobfrusher, who made Knotwork, so people can find it.</p>
      <label className="mt-6 flex min-h-11 items-center gap-3 text-charcoal">
        <input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} className="size-5" />
        Put our names and the date on the first picture
      </label>
      <p role="alert" className="mt-4 text-danger empty:hidden">
        {problem}
      </p>

      <section aria-labelledby="all-heading" className="mt-8">
        <h2 id="all-heading" className="text-xl text-charcoal">
          Everything on one picture
        </h2>
        <fieldset className="mt-3 flex flex-wrap gap-x-6">
          <legend className="sr-only">Shape</legend>
          {(Object.keys(SHAPES) as Shape[]).map((key) => (
            <label key={key} className="flex min-h-11 items-center gap-2 text-charcoal">
              <input type="radio" name="shape" checked={shape === key} onChange={() => setShape(key)} className="size-5" />
              {SHAPES[key].label}
            </label>
          ))}
        </fieldset>
        <div className="mt-3 max-w-sm">
          <canvas ref={summary} role="img" aria-label={`All the figures, as a ${SHAPES[shape].label.toLowerCase()}`} className="h-auto w-full rounded-lg border border-charcoal/15" />
          <button type="button" className={`${BUTTON} mt-3 w-full justify-center`} onClick={() => go(summary.current!, `wedding-wrapped-all-${shape}.png`)}>
            {canShare ? "Share" : "Save"}
            <span className="sr-only">: everything on one picture</span>
          </button>
        </div>
      </section>

      <h2 className="mt-10 text-xl text-charcoal">One at a time</h2>
      <ul className="mt-4 flex snap-x gap-6 overflow-x-auto pb-4" aria-label="Pictures">
        {slides.map((slide, i) => (
          <li key={slide.kicker} className="relative w-64 shrink-0 snap-start">
            <canvas
              ref={(el) => {
                canvases.current[i] = el;
              }}
              role="img"
              aria-label={`${slide.kicker}: ${slide.big} ${slide.line}`.trim()}
              className="aspect-[9/16] w-full rounded-lg border border-charcoal/15"
            />
            <button type="button" className={`${BUTTON} mt-3 w-full justify-center`} onClick={() => go(canvases.current[i]!, `wedding-wrapped-${i + 1}.png`)}>
              {canShare ? "Share" : "Save"}
              <span className="sr-only">: {slide.kicker}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
