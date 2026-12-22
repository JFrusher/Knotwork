"use client";

import { useRef, useState } from "react";
import { qrPath } from "@/apps/stationery/core/template/qr";
import { Button, Check } from "@/components/ui/controls";
import { download } from "@/lib/data/file";
import { reportError } from "@/lib/sentry/report";

/** The logo's white patch, as a share of the code's width: under 5% of its area, where level H can lose 30%. */
const PATCH = 0.22;
const PNG_PX = 1200;

/** The link as a code to scan, for a card or a screen, and as a picture to keep. Drawn here; nothing is sent anywhere. */
export function LinkQrCode({ url, name }: { url: string; name: string }) {
  const [logo, setLogo] = useState(true);
  const [failed, setFailed] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const { pathD, view } = qrPath(url, logo ? "H" : "M");
  // The code without its quiet border, which starts at 0.
  const size = view.w + view.x * 2;
  const patch = size * PATCH;
  const mark = patch * 0.86;

  const save = async () => {
    setFailed(false);
    try {
      download(`${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rsvp"}-qr-code.png`, await pngOf(svg.current!));
    } catch (cause) {
      reportError(cause, "QR code picture");
      setFailed(true);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <svg ref={svg} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`QR code for the ${name} link`} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="size-32 rounded bg-white">
        <path d={pathD} fill="#000" />
        {logo ? (
          <>
            <rect x={(size - patch) / 2} y={(size - patch) / 2} width={patch} height={patch} rx={patch * 0.18} fill="#fff" />
            <g data-logo transform={`translate(${(size - mark) / 2} ${(size - mark) / 2}) scale(${mark / 32})`}>
              <KnotworkMark />
            </g>
          </>
        ) : null}
      </svg>
      <div className="flex flex-col items-start gap-2">
        <Button onClick={() => void save()}>Download QR code</Button>
        <Check label="Knotwork logo in the middle" checked={logo} onChange={setLogo} />
        {failed ? <p role="alert" className="text-xs text-danger">The picture could not be made. Take a screenshot of the code instead.</p> : null}
      </div>
    </div>
  );
}

/** `app/icon.svg`, drawn in line so that it goes into the downloaded picture too. */
function KnotworkMark() {
  return (
    <>
      <rect width="32" height="32" rx="6" fill="#1C1917" />
      <circle cx="16" cy="16" r="7.5" fill="none" stroke="#D4AF37" strokeWidth="1.6" />
      {[[16, 5.8], [23.2, 8.8], [26.2, 16], [23.2, 23.2], [16, 26.2], [8.8, 23.2], [5.8, 16], [8.8, 8.8]].map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="1.7" fill="#FDFBF7" />
      ))}
    </>
  );
}

/** The code as a PNG big enough to print, on white: a clear background vanishes on a dark page. */
async function pngOf(svg: SVGSVGElement): Promise<Blob> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", String(PNG_PX));
  copy.setAttribute("height", String(PNG_PX));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PNG_PX;
  const draw = canvas.getContext("2d")!;
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, PNG_PX, PNG_PX);
  draw.drawImage(image, 0, 0, PNG_PX, PNG_PX);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("The canvas gave no picture");
  return blob;
}
