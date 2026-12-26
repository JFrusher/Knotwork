import { MAX_PAGES } from "@/lib/money/readQuote";

/** Long enough to read small print, small enough to send. */
const MAX_EDGE = 1600;

/** Drawn afresh as a JPEG, so where and when a photo was taken do not go with it. */
function jpeg(picture: ImageBitmap): string {
  const scale = Math.min(1, MAX_EDGE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const draw = canvas.getContext("2d")!;
  // A clear background would come out black.
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

export async function photoPage(file: File): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture could not be opened. Try a JPEG or a PNG.");
  });
  return jpeg(picture);
}

/**
 * A PDF read in the browser: the file itself goes nowhere. A typed one gives its
 * words; a scan has none, and gives a picture of each page.
 */
export async function pdfContents(file: File): Promise<{ text: string; wordless: number[] } | { pages: string[] }> {
  // The legacy build: the modern one needs features older iPhones lack.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    let text = "";
    // Pages with no words on a PDF that has some: left out, and said so.
    const wordless: number[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const content = await (await pdf.getPage(number)).getTextContent();
      const words = content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join("");
      if (!words.trim()) wordless.push(number);
      text += `${words}\n`;
    }
    // Runs of spaces are only layout, and count against the limit.
    text = text.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
    if (text) return { text, wordless };
    if (pdf.numPages > MAX_PAGES) throw new Error(`That scan has ${pdf.numPages} pages, and ${MAX_PAGES} is the most that can be read.`);
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MAX_EDGE / Math.max(size.width, size.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      // shortcut: no wasm decoders, so a JBIG2 or JPEG 2000 scan draws blank; they see that before sending. Serve pdf.js's wasm if it happens.
      await page.render({ canvas, viewport }).promise;
      pages.push(canvas.toDataURL("image/jpeg", 0.8));
    }
    return { pages };
  } finally {
    await task.destroy();
  }
}
