// Draws the README's landing page: one self-contained SVG per part, plus the <p> block in README.md that stacks them.
// Each part starts on the colour the one above ends on. Text is drawn as paths, so it looks the same everywhere.
// Run: node docs/readme/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";

const here = new URL(".", import.meta.url);
const app = "https://knotwork-suite.vercel.app";
const W = 440;
const INK = "#1c1a18";
const SOFT = "#5c5650";
const GOLD = "#9a7d46";
const PALE = "#f7f4ee";
const DIM = "#b9b4c4";

const font = (name) => fontkit.openSync(fileURLToPath(new URL(`../../suite/public/fonts/${name}-Regular.ttf`, here)));
const FONTS = { m: font("Marcellus"), l: font("Lato"), s: font("GreatVibes") };

let glyphs = new Map();

/** One line of text as paths. x is the centre unless anchor is "start". */
function text(x, y, str, size, { f = "l", fill = INK, anchor = "middle", spacing = 0, cls = "" } = {}) {
  const face = FONTS[f];
  const scale = size / face.unitsPerEm;
  const run = face.layout(str);
  const width = run.positions.reduce((sum, p) => sum + p.xAdvance * scale + spacing, -spacing);
  let at = anchor === "middle" ? x - width / 2 : x;
  const uses = run.glyphs.map((glyph, i) => {
    const id = `${f}${glyph.id}`;
    if (!glyphs.has(id)) glyphs.set(id, glyph.path.toSVG());
    const use = `<use href="#${id}" transform="translate(${at.toFixed(2)} ${y}) scale(${scale.toFixed(5)} ${(-scale).toFixed(5)})"/>`;
    at += run.positions[i].xAdvance * scale + spacing;
    return use;
  });
  return `<g fill="${fill}" class="${cls}">${uses.join("")}</g>`;
}
const lines = (x, y, rows, size, leading, options) => rows.map((row, i) => text(x, y + i * leading, row, size, options)).join("");

const jpg = (name) => `data:image/jpeg;base64,${readFileSync(new URL(`img/${name}.jpg`, here)).toString("base64")}`;
const image = (name, x, y, w, h, extra = "") => `<image href="${jpg(name)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" ${extra}/>`;
/** A screenshot with rounded corners and a soft shadow. */
function shot(name, x, y, w, h, cls = "") {
  const id = `c-${name}`;
  return `<g class="${cls}"><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/></clipPath><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" filter="url(#shadow)"/>${image(name, x, y, w, h, `clip-path="url(#${id})"`)}</g>`;
}
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const button = (y, fill, colour) => `<rect x="${W / 2 - 80}" y="${y}" width="160" height="46" rx="23" fill="${fill}"/>${text(W / 2, y + 29, "Open Knotwork", 16, { fill: colour })}`;
const eyebrow = (y, str, fill = GOLD) => text(W / 2, y, str, 12, { fill, spacing: 3 });
const heading = (y, rows, fill = INK, size = 33) => lines(W / 2, y, rows, size, size * 1.18, { f: "m", fill });
const body = (y, rows, fill = SOFT) => lines(W / 2, y, rows, 17, 26, { fill });

// --- the parts ---------------------------------------------------------------

function table() {
  const top = 200;
  const menu = ["TO BEGIN", "Heritage tomatoes", "TO FOLLOW", "Roast chicken", "TO FINISH", "Lemon tart"];
  return `<mask id="fade">${rect(0, top, W, 330, "url(#fadeg)")}</mask>
<linearGradient id="fadeg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".18" stop-color="#fff"/><stop offset=".76" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
${text(W / 2, 72, "Knotwork", 50, { f: "m" })}${body(108, ["Plan the whole wedding once.", "Every name lands on every table."])}${button(158, INK, "#fff")}
<g mask="url(#fade)">${image("table", 0, top, W, 330)}</g>
<clipPath id="write"><rect class="write" x="170" y="${top + 34}" width="104" height="40"/></clipPath>
<g clip-path="url(#write)">${text(222, top + 64, "Priya", 27, { f: "s" })}</g>${text(222, top + 82, "TABLE 4", 9, { f: "m", spacing: 2 })}
${text(226, top + 164, "Robin & Sasha", 18, { f: "s" })}${lines(226, top + 193, menu, 8.5, 16.5, { f: "m", spacing: 0.8 })}`;
}

function chairs(cx, cy, n, colour, offset, gap = 7) {
  return `<circle cx="${cx}" cy="${cy}" r="24" fill="#fff" stroke="#cfc6b8"/>${Array.from({ length: 8 }, (_, k) => {
    const x = (cx + 38 * Math.cos((k * Math.PI) / 4)).toFixed(1);
    const y = (cy + 38 * Math.sin((k * Math.PI) / 4)).toFixed(1);
    const empty = k === gap;
    return `<circle ${empty || offset === undefined ? "" : `class="seat" style="animation-delay:${((offset * 8 + k) * 0.05).toFixed(2)}s"`} cx="${x}" cy="${y}" r="9" fill="${empty ? "#fff" : colour}" stroke="#cfc6b8"/>`;
  }).join("")}${text(cx, cy + 5, String(n), 14, { f: "m" })}`;
}

function spreadsheet() {
  const rows = [["2", "Priya", "T7/T3"], ["3", "Tom", "T2 ??"], ["4", "Ana", "T4?"], ["5", "Kofi", "move!"], ["6", "Mei", "???"]];
  const sheet = rows.map(([n, name, note], i) => {
    const y = 226 + i * 28;
    return `${rect(70, y, 300, 28, "#fff", 'stroke="#ddd"')}<path d="M118 ${y}v28M262 ${y}v28" stroke="#ddd"/>${text(94, y + 19, n, 13, { fill: "#999" })}${text(130, y + 19, name, 14, { anchor: "start" })}${text(274, y + 19, note, 14, { fill: "#c0392b", anchor: "start" })}`;
  }).join("");
  const colours = ["#8a7560", "#7f9a86", "#b59a6a", "#8ea3b8", "#b08a86", "#7f9a86"];
  const room = colours.map((colour, i) => chairs(75 + (i % 3) * 145, 446 + Math.floor(i / 3) * 108, i + 1, colour, i)).join("");
  return `${heading(62, ["Seating plans weren't", "meant for spreadsheets."])}
${body(146, ["Knotwork started because doing a seating", "plan in Excel was painful and I couldn't", "visualise it."])}${sheet}
<path d="M220 374v18m-7-7 7 7 7-7" fill="none" stroke="#8a7560" stroke-width="2"/>${room}
${body(640, ["See the room. Drag people in.", "Keep the right people apart."])}${shot("room", 40, 696, 360, 272)}`;
}

function oneChange() {
  const card = (number, cls) => `<g class="${cls}">${text(320, 264, `TABLE ${number}`, 12, { f: "m", spacing: 2 })}</g>`;
  const block = (y, time, later, name, fill) =>
    `<g class="slide">${rect(96, y, 290, 46, fill, 'rx="9" stroke="#d8cdb8"')}${text(114, y + 29, name, 16, { f: "m", anchor: "start" })}<g class="before">${text(352, y + 29, time, 14, { fill: SOFT })}</g><g class="after">${text(352, y + 29, later, 14, { fill: GOLD })}</g></g>`;
  return `${eyebrow(46, "ONE CHANGE, EVERYWHERE")}${heading(90, ["Move it once.", "Everything follows."])}
${body(172, ["Change a seat. The place card changes too."])}
${chairs(80, 250, 4, "#d9cfbf", undefined, 0)}${chairs(196, 250, 7, "#d9cfbf", undefined, 0)}<circle class="move" cx="118" cy="250" r="9" fill="#8a7560"/>
${rect(262, 204, 116, 80, "#fff", 'rx="6" filter="url(#shadow)"')}${text(320, 240, "Priya", 24, { f: "s" })}${card(4, "before")}${card(7, "after")}
${body(336, ["Move the ceremony. The day moves with it."])}
${block(362, "13:30", "14:00", "Ceremony", "#f4e9d3")}${block(416, "14:30", "15:00", "Drinks reception", "#fff")}${block(470, "15:45", "16:15", "Group photographs", "#fff")}`;
}

const charis = () => `${eyebrow(46, "CHARIS, YOUR ASSISTANT")}${heading(92, ["Stuck? Ask."])}
${body(132, ["She spots who still needs a seat,", "shows her plan, and waits for your yes."])}${shot("charis", 50, 184, 340, 358)}`;

const guests = () => `${eyebrow(46, "GUESTS")}${heading(90, ["Send one link.", "Replies fill the list."])}
${body(172, ["One invitation and reply link per household."])}${shot("invite", 30, 196, 380, 237)}
${body(478, ["And your wedding website tells them", "where they sit."])}${shot("seat", 30, 526, 380, 260)}`;

const style = () => `${eyebrow(46, "YOUR STYLE")}${heading(92, ["Pick a look."])}
${body(132, ["Classic, Modern, Script, or one of your own,", "on your website and your printed cards."])}
${shot("look-classic", 30, 186, 380, 208)}${shot("look-modern", 30, 186, 380, 208, "fadeA")}${shot("look-script", 30, 186, 380, 208, "fadeB")}`;

function evening() {
  const lights = Array.from({ length: 11 }, (_, i) => {
    const x = 20 + i * 40;
    const y = 138 + 22 * Math.sin((Math.PI * (i % 5)) / 4);
    return `<g class="twinkle" style="animation-delay:${((i * 0.37) % 2).toFixed(2)}s"><circle cx="${x}" cy="${y.toFixed(1)}" r="11" fill="#ffc86a" opacity=".25"/><circle cx="${x}" cy="${y.toFixed(1)}" r="3.5" fill="#ffe2a6"/></g>`;
  }).join("");
  return `${lights}${text(W / 2, 212, "Evening falls.", 24, { f: "m", fill: PALE })}`;
}

const onTheDay = () => `${eyebrow(46, "ON THE DAY", "#c9b27c")}${heading(90, ["In your pocket,", "signal or not."], PALE)}
${body(172, ["What is on now, who to ring, where", "a guest sits, and which group shot is next."], DIM)}
${rect(95, 226, 250, 340, "#05040a", 'rx="30"')}${shot("binder-now", 103, 236, 234, 324)}${shot("binder-find", 103, 236, 234, 324, "swap")}`;

const afterwards = () => `${eyebrow(46, "AFTERWARDS", "#c9b27c")}${heading(90, ["Your wedding,", "in big numbers."], PALE)}
${body(172, ["Pictures to share, counted from your own planning."], DIM)}${shot("wrapped", 100, 200, 240, 426)}`;

const finale = () => `${eyebrow(46, "FREE \u00b7 PRIVATE \u00b7 OPEN SOURCE", "#c9b27c")}${heading(104, ["The whole wedding,", "in one place."], PALE, 39)}
${body(196, ["No ads, no paid tier, no sign-up to start."], DIM)}${button(226, PALE, "#100f14")}
<g transform="rotate(-3 220 420)">${shot("home", 16, 314, 408, 186)}</g>`;

const PARTS = [
  ["1-table", 530, ["#f1ece5", "#f1ece5"], table, "Knotwork. Plan the whole wedding once. Every name lands on every table. Open Knotwork. A place setting with a name card for Priya at table 4 and a menu for Robin and Sasha."],
  ["2-spreadsheet", 1000, ["#f1ece5", [0.06, "#fcfaf6"], "#fcfaf6"], spreadsheet, "Seating plans weren't meant for spreadsheets. Knotwork started because doing a seating plan in Excel was painful and I couldn't visualise it. See the room. Drag people in. Keep the right people apart."],
  ["3-one-change", 552, ["#fcfaf6", "#f7f1e6"], oneChange, "Move it once. Everything follows. Change a seat and the place card changes too. Move the ceremony and the day moves with it."],
  ["4-charis", 580, ["#f7f1e6", "#f6ebdd"], charis, "Charis, your assistant. Stuck? Ask. She spots who still needs a seat, shows her plan, and waits for your yes."],
  ["5-guests", 820, ["#f6ebdd", [0.25, "#f5e6e0"], [0.8, "#f5e6e0"], "#f6ebe0"], guests, "Send one link. Replies fill the list. One invitation and reply link per household. Your wedding website tells guests where they sit."],
  ["6-style", 430, ["#f6ebe0", "#f6eee0"], style, "Pick a look: Classic, Modern, Script, or one of your own, on your website and your printed cards."],
  ["7-evening", 250, ["#f6eee0", [0.28, "#e8c9a0"], [0.58, "#8a6272"], [0.84, "#2e2a3f"], "#25212f"], evening, "Evening falls."],
  ["8-on-the-day", 600, ["#25212f", "#1b1823"], onTheDay, "On the day. In your pocket, signal or not. What is on now, who to ring, where a guest sits, and which group shot is next."],
  ["9-afterwards", 660, ["#1b1823", "#171421"], afterwards, "Afterwards. Your wedding, in big numbers. Pictures to share, counted from your own planning."],
  ["10-open", 580, ["#171421", [0.3, "#100f14"], "#100f14"], finale, "Free, private, open source. The whole wedding, in one place. No ads, no paid tier, no sign-up to start. Open Knotwork."],
];

const CSS = `
.write{animation:write 4s ease-out infinite alternate;transform-box:fill-box;transform-origin:left}
@keyframes write{0%{transform:scaleX(0)}45%,100%{transform:scaleX(1)}}
.seat{animation:fly 7s ease-out infinite both}
@keyframes fly{0%{transform:translateY(-60px);opacity:0}10%,94%{transform:none;opacity:1}100%{opacity:0}}
.before,.after,.move,.slide{animation:8s ease-in-out infinite}
.before{animation-name:before}.after{animation-name:after}.move{animation-name:move}.slide{animation-name:slide}
.after{opacity:0}
@keyframes before{0%,35%{opacity:1}45%,85%{opacity:0}95%,100%{opacity:1}}
@keyframes after{0%,35%{opacity:0}45%,85%{opacity:1}95%,100%{opacity:0}}
@keyframes move{0%,30%{transform:none}45%,85%{transform:translateX(116px)}97%,100%{transform:none}}
@keyframes slide{0%,30%{transform:none}45%,85%{transform:translateX(18px)}97%,100%{transform:none}}
.fadeA,.fadeB,.swap{opacity:0;animation:9s infinite}
.fadeA{animation-name:fadeA}.fadeB{animation-name:fadeB}.swap{animation-name:swap}
@keyframes fadeA{0%,28%{opacity:0}36%,94%{opacity:1}100%{opacity:0}}
@keyframes fadeB{0%,61%{opacity:0}69%,94%{opacity:1}100%{opacity:0}}
@keyframes swap{0%,45%{opacity:0}55%,92%{opacity:1}100%{opacity:0}}
.twinkle{animation:twinkle 2s ease-in-out infinite alternate}
@keyframes twinkle{to{opacity:.3}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

const tags = PARTS.map(([name, height, colours, draw, alt], index) => {
  glyphs = new Map();
  const content = draw();
  const stops = colours.map((c, i) => {
    const [offset, colour] = Array.isArray(c) ? c : [i === 0 ? 0 : 1, c];
    return `<stop offset="${offset}" stop-color="${colour}"/>`;
  }).join("");
  // Only the two ends of the whole page are rounded; every join between parts is square.
  const r = 18;
  const outline = index === 0 ? `M0 ${r}Q0 0 ${r} 0H${W - r}Q${W} 0 ${W} ${r}V${height}H0Z` : index === PARTS.length - 1 ? `M0 0H${W}V${height - r}Q${W} ${height} ${W - r} ${height}H${r}Q0 ${height} 0 ${height - r}Z` : `M0 0H${W}V${height}H0Z`;
  const paths = [...glyphs].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join("");
  writeFileSync(new URL(`${name}.svg`, here), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}"><style>${CSS}</style><defs>${paths}<filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#2a1d10" flood-opacity=".18"/></filter><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient><clipPath id="page"><path d="${outline}"/></clipPath></defs><g clip-path="url(#page)">${rect(0, 0, W, height, "url(#bg)")}${content}</g></svg>\n`);
  return `<a href="${app}"><img align="top" width="520" src="docs/readme/${name}.svg" alt="${alt}"></a>`;
});

const readme = new URL("../../README.md", here);
const marked = /(<!-- landing:start -->)[\s\S]*?(<!-- landing:end -->)/;
const current = readFileSync(readme, "utf8");
if (!marked.test(current)) throw new Error("README.md has no landing:start / landing:end markers");
writeFileSync(readme, current.replace(marked, (_, start, end) => `${start}\n<p align="center">${tags.join("<br>")}</p>\n${end}`));
