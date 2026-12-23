import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { longDate } from "@/lib/dates";
import { readGuests } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { FACE_SCALE, LETTERING, type ColourId } from "@/lib/style/kit";
import { paletteOf, type Style } from "@/lib/style/style";
import { wordsOf } from "@/lib/words/words";
import { BUNDLED_FONTS } from "../assets/fonts";
import { useStationery } from "../state/store";
import styles from "./StyleScene.module.css";

/**
 * A couple's style on their day: pictures of blank paper and undyed cloth
 * (`public/our-style`), dyed and printed here with their colours and names.
 * Nothing is made per couple and nothing leaves the browser.
 */

/** The size the pictures were made at; the whole stage is scaled from it. */
const WIDTH = 1440;
const HEIGHT = 1080;

type Corner = [number, number];
/** Of a sheet of paper in the picture, clockwise from its top left, as parts of the whole. */
type Corners = [Corner, Corner, Corner, Corner];
type Dyed = "cloth" | "wax" | "flower";
type Paper = "invite" | "mini" | "menu" | "place" | "banner";

export const SCENES = {
  invite: {
    title: "Invitation",
    dyed: ["cloth", "wax", "flower"],
    papers: {
      invite: [[0.39024, 0.12725], [0.75534, 0.17059], [0.71623, 0.86064], [0.34128, 0.81715]],
      mini: [[0.74618, 0.69271], [0.99148, 0.64052], [1.01956, 0.8452], [0.77239, 0.89821]],
    },
  },
  table: {
    title: "Menu and place card",
    dyed: ["cloth", "wax", "flower"],
    papers: {
      menu: [[0.39538, 0.395], [0.59816, 0.39015], [0.63651, 0.88014], [0.38351, 0.8877]],
      place: [[0.38488, 0.09454], [0.62921, 0.09454], [0.62426, 0.28036], [0.3893, 0.28036]],
    },
  },
  banner: {
    title: "Welcome banner",
    dyed: ["wax", "flower"],
    papers: { banner: [[0.29255, 0.14537], [0.66658, 0.14477], [0.66739, 0.81697], [0.29154, 0.81652]] },
  },
} satisfies Record<string, { title: string; dyed: Dyed[]; papers: Partial<Record<Paper, Corners>> }>;
export type SceneId = keyof typeof SCENES;

/** Each kit colour set as napkins and envelopes, candles and wax, and flowers. */
const DYES: Record<ColourId, Record<Dyed, string>> = {
  gold: { cloth: "#e2cfa6", wax: "#b8924e", flower: "#fff0d6" },
  sage: { cloth: "#a5b59f", wax: "#71876f", flower: "#ffffff" },
  blush: { cloth: "#e2b9ad", wax: "#bb7a6c", flower: "#f5cfc6" },
  navy: { cloth: "#3d567f", wax: "#c3cad4", flower: "#eaf0fa" },
  terracotta: { cloth: "#cc7652", wax: "#a54d2f", flower: "#f6c6a6" },
  burgundy: { cloth: "#7d2b42", wax: "#661d31", flower: "#dfa3af" },
  "dusty-blue": { cloth: "#94b2c8", wax: "#5f849f", flower: "#e4eef6" },
  mono: { cloth: "#302f2c", wax: "#23211f", flower: "#ffffff" },
  forest: { cloth: "#2f5a41", wax: "#b59a54", flower: "#f4f0df" },
  lavender: { cloth: "#b7a8d0", wax: "#6d5a92", flower: "#e6dcf4" },
  coral: { cloth: "#ee9880", wax: "#b9462f", flower: "#ffd3c6" },
  copper: { cloth: "#45413e", wax: "#b06f47", flower: "#f3e2d6" },
};
const dyesOf = ({ colours }: Style): Record<Dyed, string> =>
  typeof colours === "string" ? DYES[colours] : { cloth: colours.main, wax: colours.main, flower: colours.second };

/** Font names as `fontLoader` registers them for the whole of Stationery. */
export const familyOf = (fontId: string) => BUNDLED_FONTS.find((font) => font.id === fontId)!.family;

/** Lays a flat card `w` by `h` on the four corners of its paper in the picture. */
function warp(w: number, h: number, corners: Corners): string {
  const at = ([x, y]: Corner): Corner => [x * WIDTH, y * HEIGHT];
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = [at(corners[0]), at(corners[1]), at(corners[2]), at(corners[3])];
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const d = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / d;
  const k = (ax * sy - sx * ay) / d;
  return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join()})`;
}

interface Words {
  names: string;
  date: string;
  venue: string;
  guest: string;
}

const CARDS: Record<Paper, { w: number; h: number; vars: Record<string, string>; words: (w: Words) => ReactNode }> = {
  invite: {
    w: 508,
    h: 712,
    vars: { "--gap": "17px", "--pad": "52px", "--band": "46px", fontSize: "22px" },
    words: ({ names, date, venue }) => (
      <>
        <p className={styles.quiet}>Together with their families</p>
        <Line size={72}>{names}</Line>
        <p>
          invite you to celebrate
          <br />
          their wedding
        </p>
        <hr />
        {date && <Line size={36}>{date}</Line>}
        {venue && <p>{venue}</p>}
      </>
    ),
  },
  mini: {
    w: 510,
    h: 315,
    vars: { "--gap": "6px", "--pad": "44px", "--band": "40px", "--inset": "16px", "--arch": "120px", fontSize: "20px" },
    words: () => (
      <>
        <Line size={42}>Will you be there?</Line>
        <hr />
        <p>Please let us know</p>
        <p className={styles.quiet}>at the link on your invitation</p>
      </>
    ),
  },
  menu: {
    w: 400,
    h: 850,
    vars: { "--gap": "11px", "--pad": "36px", "--band": "34px", "--inset": "14px", "--rule": "3px", "--modern": "center", fontSize: "26px" },
    words: () => (
      <>
        <Line size={68}>Menu</Line>
        <hr />
        <Line size={36}>To start</Line>
        <p>
          Garden pea soup,
          <br />
          mint and cream
        </p>
        <hr />
        <Line size={36}>Main</Line>
        <p>
          Roast chicken
          <br />
          and new potatoes
        </p>
        <hr />
        <Line size={36}>To finish</Line>
        <p>
          Strawberries
          <br />
          and shortbread
        </p>
      </>
    ),
  },
  place: {
    w: 520,
    h: 310,
    vars: { "--gap": "4px", "--pad": "40px", "--band": "44px", "--inset": "14px", "--rule": "3px", "--arch": "120px", "--modern": "center", fontSize: "34px" },
    words: ({ guest }) => (
      <>
        <Line size={96}>{guest}</Line>
        <p className={styles.quiet}>Table 1</p>
      </>
    ),
  },
  banner: {
    w: 640,
    h: 860,
    vars: { "--gap": "22px", "--pad": "62px", "--band": "60px", "--inset": "28px", "--rule": "3px", fontSize: "32px" },
    words: ({ names, date, venue }) => (
      <>
        <p>Welcome to the wedding of</p>
        <Line size={104}>{names}</Line>
        <hr />
        {date && <Line size={52}>{date}</Line>}
        {venue && <p className={styles.quiet}>{venue}</p>}
      </>
    ),
  },
};

/** A line in the names' font. It never wraps: too long, it shrinks (`fitLines`). */
const Line = ({ size, children }: { size: number; children: ReactNode }) => (
  <p className={styles.line} style={{ "--size": `${size}px` } as CSSProperties}>
    {children}
  </p>
);

function fitLines(stage: HTMLElement) {
  for (const line of stage.querySelectorAll<HTMLElement>(`.${styles.line}`)) {
    line.style.fontSize = "";
    const inside = getComputedStyle(line.parentElement!);
    const room = line.parentElement!.clientWidth - Number.parseFloat(inside.paddingLeft) - Number.parseFloat(inside.paddingRight);
    if (line.offsetWidth > room) line.style.fontSize = `${(Number.parseFloat(getComputedStyle(line).fontSize) * room) / line.offsetWidth}px`;
  }
}

const maskOf = (name: string): CSSProperties => ({ maskImage: `url(/our-style/${name}.webp)`, WebkitMaskImage: `url(/our-style/${name}.webp)` });

export function StyleScene({ scene, style, label }: { scene: SceneId; style: Style; label: string }) {
  const doc = useKnotworkStore((s) => s.doc);
  // Drawn again once they load, so long names are fitted in the right font.
  useStationery((s) => s.fonts);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const { dyed, papers } = SCENES[scene];
  const palette = paletteOf(style);
  const dyes = dyesOf(style);
  const lettering = LETTERING[style.lettering];
  const words: Words = {
    names: doc.event.coupleNames.trim() || "Your names",
    date: doc.event.date ? longDate(doc.event.date, wordsOf(doc.event)) : "",
    venue: doc.event.venueName.trim(),
    guest: Object.values(readGuests(doc)).find((guest) => guest.firstName.trim())?.firstName.trim() ?? "Guest name",
  };

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setScale(entry!.contentRect.width / WIDTH));
    watch.observe(frame.current!);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => fitLines(stage.current!));

  const print = {
    "--ground": palette.ground,
    "--ink": palette.text,
    "--quiet": palette.quiet,
    "--accent": palette.accent,
    "--line": palette.line,
    "--names-ink": style.layout === "script" ? palette.accent : palette.text,
    "--names": `"${familyOf(lettering.heading)}"`,
    "--words": `"${familyOf(lettering.body)}"`,
    "--scale": FACE_SCALE[lettering.heading],
  } as CSSProperties;

  return (
    <div ref={frame} className={styles.frame} role="img" aria-label={label}>
      <div ref={stage} className={styles.stage} style={{ ...print, transform: `scale(${scale})` }}>
        <img src={`/our-style/${scene}.webp`} alt="" />
        {dyed.map((part) => (
          <div key={part} className={styles.layer} style={{ background: dyes[part], ...maskOf(`${scene}-${part}`) }} />
        ))}
        {(Object.entries(papers) as [Paper, Corners][]).map(([paper, corners]) => {
          const { w, h, vars, words: written } = CARDS[paper];
          return (
            <div key={paper} className={styles.layer} style={maskOf(`${scene}-${paper}`)}>
              <div className={styles.card} data-layout={style.layout} style={{ ...vars, width: w, height: h, transform: warp(w, h, corners) } as CSSProperties}>
                <div className={styles.outer} />
                <div className={styles.inner} />
                <div className={styles.words}>{written(words)}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
