import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PAPER = "#fffdf8";
const GOLD = "#b49a6a";
const INK = "#2b2620";

/** Leaves in pairs along a curve from a bottom corner, shrinking to the tip. */
function sprig(): string {
  const [from, bend, to] = [[80, 565], [95, 330], [250, 210]] as const;
  const at = (t: number, i: 0 | 1) => (1 - t) ** 2 * from[i] + 2 * (1 - t) * t * bend[i] + t ** 2 * to[i];
  const leaf = (x: number, y: number, turn: number, long: number) =>
    `<path transform="translate(${x} ${y}) rotate(${turn})" d="M0 0Q${long / 2} ${-long / 3} ${long} 0Q${long / 2} ${long / 3} 0 0Z" fill="#8d9b83"/>`;
  const leaves = Array.from({ length: 9 }, (_, n) => {
    const t = 0.08 + n * 0.11;
    const heading = (Math.atan2(at(t + 0.01, 1) - at(t, 1), at(t + 0.01, 0) - at(t, 0)) * 180) / Math.PI;
    const long = 52 - n * 3.5;
    return [-46, 46].map((side) => leaf(at(t, 0), at(t, 1), heading + side, long)).join("");
  }).join("");
  const stem = `<path d="M${from}Q${bend} ${to}" fill="none" stroke="#8d9b83" stroke-width="3"/>`;
  return stem + leaves + leaf(to[0], to[1], -38, 26);
}

/** Paper, a double gold rule, a sprig in two corners and two linked rings. */
const PAGE = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="${PAPER}"/>
<g fill="none" stroke="${GOLD}"><rect x="24" y="24" width="1152" height="582" stroke-width="4"/><rect x="38" y="38" width="1124" height="554" stroke-width="1.5"/>
<circle cx="580" cy="130" r="30" stroke-width="5"/><circle cx="620" cy="130" r="30" stroke-width="5"/></g>
<g>${sprig()}</g><g transform="rotate(180 600 315)">${sprig()}</g></svg>`;

/**
 * The link preview for what a couple send their guests. It names nobody: the
 * page is sealed under a key the server never sees, so it could not. The words
 * and rings sit in the middle square, which is all some chat apps show.
 */
export async function invitationCard(headline: string, line: string) {
  const [script, serif] = await Promise.all([
    readFile(join(process.cwd(), "public/fonts/GreatVibes-Regular.ttf")),
    readFile(join(process.cwd(), "public/fonts/CormorantGaramond-Medium.ttf")),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", color: INK }}>
        <img alt="" width={size.width} height={size.height} src={`data:image/svg+xml,${encodeURIComponent(PAGE)}`} />
        <div style={{ position: "absolute", top: 150, left: 0, width: "100%", height: 430, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          {/* Word by word: the script's own space is so narrow the words run together. */}
          <div style={{ display: "flex", gap: 34, fontFamily: "Script", fontSize: headline.length > 11 ? 110 : 140, lineHeight: 1.3 }}>
            {headline.split(" ").map((word) => (
              <div key={word}>{word}</div>
            ))}
          </div>
          <div style={{ width: 120, height: 2, margin: "26px 0", backgroundColor: GOLD }} />
          <div style={{ fontFamily: "Serif", fontSize: 34, letterSpacing: 6, textTransform: "uppercase", color: "#625d55" }}>{line}</div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Script", data: script }, { name: "Serif", data: serif }] },
  );
}
