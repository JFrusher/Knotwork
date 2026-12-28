/* Draws the printable templates in public/templates. Run from suite/ after changing it: node scripts/make-templates.mjs (needs pdftoppm, from poppler). */
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";

const [W, H, M] = [595.28, 841.89, 40]; // A4, in points
const CHARCOAL = rgb(0x1c / 255, 0x19 / 255, 0x17 / 255);
const SLATE = rgb(0x44 / 255, 0x40 / 255, 0x3c / 255);
const GOLD = rgb(0xd4 / 255, 0xaf / 255, 0x37 / 255);

async function sheet(name, title, hint, draw) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = async (file) => pdf.embedFont(await readFile(`public/fonts/${file}`), { subset: true });
  const head = await font("Marcellus-Regular.ttf");
  const body = await font("CrimsonText-Regular.ttf");
  const page = pdf.addPage([W, H]);
  const text = (string, x, y, size = 11, face = body, color = SLATE) => page.drawText(string, { x, y, size, font: face, color });
  const centred = (string, cx, y, size, face, color) => text(string, cx - (face ?? body).widthOfTextAtSize(string, size) / 2, y, size, face, color);
  const rule = (x1, y, x2, color = SLATE, thickness = 0.5) => page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, color, thickness });

  text(title, M, H - 62, 24, head, CHARCOAL);
  text(hint, M, H - 82);
  rule(M, H - 94, W - M, GOLD, 1.5);
  draw({ page, text, centred, rule, head });
  text("Free from Knotwork. Change it on screen instead: knotwork.frusher.co.uk/seating-chart-maker", M, 28, 9);
  pdf.setTitle(title);
  await writeFile(`public/templates/${name}.pdf`, await pdf.save());
  execFileSync("pdftoppm", ["-png", "-singlefile", "-r", "50", `public/templates/${name}.pdf`, `public/templates/${name}`]);
}

await sheet("round-table-plan", "Round table plan", "Six tables of eight. Number each table, then write a name at each seat.", ({ page, centred, rule }) => {
  const column = (W - 2 * M) / 2;
  for (let table = 0; table < 6; table++) {
    const cx = M + column * (table % 2) + column / 2;
    const cy = H - 188 - Math.floor(table / 2) * 232;
    page.drawCircle({ x: cx, y: cy, size: 36, borderColor: GOLD, borderWidth: 1.5 });
    centred("Table", cx, cy + 8, 11);
    rule(cx - 14, cy - 12, cx + 14);
    for (let seat = 0; seat < 8; seat++) {
      const angle = (seat * Math.PI) / 4;
      const x = cx + Math.cos(angle) * 78;
      const y = cy + Math.sin(angle) * 82;
      rule(x - 40, y, x + 40);
    }
  }
});

await sheet("table-list", "Table by table seating list", "Eight tables of ten. One box for each table.", ({ page, text, rule, head }) => {
  const column = (W - 2 * M - 16) / 2;
  for (let table = 0; table < 8; table++) {
    const x = M + (column + 16) * (table % 2);
    const top = H - 110 - Math.floor(table / 2) * 172;
    page.drawRectangle({ x, y: top - 164, width: column, height: 164, borderColor: SLATE, borderWidth: 0.5 });
    text("Table", x + 8, top - 17, 12, head, CHARCOAL);
    rule(x + 46, top - 19, x + column - 8);
    for (let seat = 0; seat < 10; seat++) {
      const y = top - 36 - seat * 13.5;
      text(String(seat + 1), x + 8, y, 8);
      rule(x + 22, y, x + column - 8, SLATE, 0.3);
    }
  }
});

await sheet("guest-list", "Wedding guest list", "Fill in the table column last, once everyone has replied.", ({ text, rule, head }) => {
  const columns = [["Name", M], ["Reply", 250], ["Food needs", 310], ["Table", 500]];
  for (const [label, x] of columns) text(label, x, H - 115, 11, head, CHARCOAL);
  for (let row = 0; row < 30; row++) rule(M, H - 142 - row * 22, W - M, SLATE, 0.3);
});
