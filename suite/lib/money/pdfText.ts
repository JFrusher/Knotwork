/** The words of a typed PDF, read in the browser: the file itself goes nowhere. A scan gives "". */
export async function pdfText(file: File): Promise<string> {
  // The legacy build: the modern one needs features older iPhones lack.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    let text = "";
    for (let page = 1; page <= pdf.numPages; page += 1) {
      const content = await (await pdf.getPage(page)).getTextContent();
      text += `${content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join("")}\n`;
    }
    // Runs of spaces are only layout, and count against the limit.
    return text.replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  } finally {
    await task.destroy();
  }
}
