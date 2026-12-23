import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { download } from "@/lib/data/file";
import { reportError } from "@/lib/sentry/report";
import { useSay } from "@/lib/words/useWords";
import { LOOK_NAMES, LOOKS, readLook, readOurs, type Look } from "@/lib/site/site";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { COLOUR_IDS, COLOURS, LETTERING, LETTERING_IDS, type Palette } from "@/lib/style/kit";
import { paletteOf, readStyle, withStyle, type Style } from "@/lib/style/style";
import { styleSheet } from "../export/styleSheet";
import { canWear } from "../state/ourStyle";
import { useStationery } from "../state/store";
import { StyleCharis } from "./StyleCharis";
import { Choice, Swatch } from "./StyleParts";
import { familyOf, SCENES, StyleScene, type SceneId } from "./StyleScene";
import styles from "./OurStyle.module.css";

/** Where a couple with no style yet start: the look their website already has. */
const FROM_LOOK: Record<Look, Style> = {
  classic: { colours: "gold", lettering: "flowing", layout: "classic" },
  modern: { colours: "sage", lettering: "clean", layout: "modern" },
  script: { colours: "blush", lettering: "handwritten", layout: "script" },
  banded: { colours: "dusty-blue", lettering: "bold", layout: "banded" },
  corners: { colours: "terracotta", lettering: "elegant", layout: "corners" },
};

/** Ready-made styles to start from. Picking one sets all three parts, each still theirs to change. */
const COMBOS: { title: string; style: Style }[] = [
  { title: "Candlelit", style: { colours: "gold", lettering: "flowing", layout: "classic" } },
  { title: "Garden party", style: { colours: "sage", lettering: "timeless", layout: "corners" } },
  { title: "Soft romance", style: { colours: "blush", lettering: "handwritten", layout: "script" } },
  { title: "Black tie", style: { colours: "navy", lettering: "elegant", layout: "classic" } },
  { title: "City", style: { colours: "mono", lettering: "clean", layout: "modern" } },
  { title: "Barn", style: { colours: "terracotta", lettering: "storybook", layout: "banded" } },
  { title: "Winter", style: { colours: "forest", lettering: "bold", layout: "corners" } },
  { title: "Summer", style: { colours: "coral", lettering: "airy", layout: "banded" } },
  { title: "Twilight", style: { colours: "lavender", lettering: "bookish", layout: "script" } },
];

const LABEL = "our style";

const PARTS = ["colours", "lettering", "layout"] as const;
const same = (a: Style, b: Style, part: (typeof PARTS)[number]) => JSON.stringify(a[part]) === JSON.stringify(b[part]);

/**
 * The couple's own style: pick colours, lettering and a layout, see them on
 * their day, and keep them. The only editor of the `style` slice; what follows
 * the style chooses that for itself.
 */
export function OurStyle({ picks, setPicks }: { picks: Partial<Style>; setPicks: (picks: Partial<Style>) => void }) {
  const saved = useKnotworkStore((s) => s.doc.style);
  const site = useKnotworkStore((s) => s.doc.site);
  const canUndo = useKnotworkStore((s) => s.past.at(-1)?.label === LABEL);
  const saveError = useKnotworkStore((s) => s.saveError);
  const saveButton = useRef<HTMLButtonElement>(null);
  const [scene, setScene] = useState<SceneId>("invite");
  const [note, setNote] = useState("");
  // Apart from the note, which a failed save takes over.
  const [sheetError, setSheetError] = useState("");
  const say = useSay();

  const style = readStyle(saved);
  // Only what they picked is laid over the saved style: the rest may change under them, from another device.
  const draft: Style = { ...(style ?? FROM_LOOK[readLook(site)]), ...picks };
  const changed = PARTS.filter((part) => !style || !same(style, draft, part));
  const pieces = useStationery((s) => s.pieces);
  const cards = pieces.filter(canWear);
  const toChange = cards.filter((piece) => !piece.ours);
  const own = typeof draft.colours === "string" ? null : draft.colours;
  const palette = paletteOf(draft);
  const pick = (part: Partial<Style>) => {
    setNote("");
    setPicks({ ...picks, ...part });
  };

  const save = () => {
    if (changed.length === 0) return;
    const { doc, setSlice } = useKnotworkStore.getState();
    setSlice("style", withStyle(doc.style, Object.fromEntries(changed.map((part) => [part, draft[part]]))), { label: LABEL });
    setPicks({});
    setNote("Saved as our style.");
  };

  const undo = () => {
    useKnotworkStore.getState().undo();
    setNote("Put back.");
    // Undo goes once it has nothing left to take back, and the keyboard's place with it.
    saveButton.current!.focus();
  };

  const putAllIn = () => {
    useStationery.getState().setOurs(toChange.map((piece) => piece.id), true);
    setNote("All your cards are in our style.");
    saveButton.current!.focus();
  };

  const getSheet = async () => {
    setSheetError("");
    setNote("Making the sheet…");
    try {
      const bytes = await styleSheet(useKnotworkStore.getState().doc, style!, useStationery.getState().fonts);
      download("our-style.pdf", new Blob([bytes as BlobPart], { type: "application/pdf" }));
      setNote("Sheet downloaded.");
    } catch (cause) {
      reportError(cause, "making the style sheet");
      setNote("");
      setSheetError(`The sheet could not be made. ${cause instanceof Error ? cause.message : ""}`);
    }
  };

  const colourName = own ? "your own colours" : COLOURS[draft.colours as keyof typeof COLOURS].title.toLowerCase();

  return (
    <div className={styles.build}>
      <div className={styles.view}>
        <StyleScene
          scene={scene}
          style={draft}
          label={`${SCENES[scene].title} in ${colourName}, ${LETTERING[draft.lettering].title.toLowerCase()} lettering, ${LOOK_NAMES[draft.layout]} layout`}
        />
        <div className={styles.scenes} role="group" aria-label="See it on">
          {(Object.keys(SCENES) as SceneId[]).map((id) => (
            <Choice key={id} on={scene === id} pick={() => setScene(id)}>
              {SCENES[id].title}
            </Choice>
          ))}
        </div>
        <div className={styles.save}>
          {/* Not disabled when there is nothing to save: it would drop the keyboard's place. */}
          <button ref={saveButton} type="button" className={styles.primary} aria-disabled={changed.length === 0} onClick={save}>
            {changed.length === 0 ? "This is our style" : "Use as our style"}
          </button>
          {canUndo && (
            <button type="button" className={styles.choice} onClick={undo}>
              Undo
            </button>
          )}
          <p role="status" className={styles.note}>
            {saveError ? `Not saved on this device. ${saveError}` : note}
          </p>
        </div>
        {style && (
          <div className={styles.save}>
            <button type="button" className={styles.choice} onClick={() => void getSheet()}>
              Download a sheet for suppliers (PDF)
            </button>
            <p className={styles.note}>{say("One page: your saved colours and their codes, your fonts and a sample card.")}</p>
            {sheetError && (
              <p role="alert" className={styles.note}>
                {sheetError}
              </p>
            )}
          </div>
        )}
        {style && cards.length > 0 && (
          <div className={styles.save}>
            {toChange.length > 0 && (
              <button type="button" className={styles.choice} onClick={putAllIn}>
                Put all your cards in our style
              </button>
            )}
            <p className={styles.note}>
              {toChange.length === 0 ? "All your cards are in our style, and change with it." : `${cards.length - toChange.length} of your ${cards.length} cards ${cards.length - toChange.length === 1 ? "is" : "are"} in our style. The rest keep the look they have.`}
            </p>
          </div>
        )}
        {style && (
          <p className={styles.note}>
            {readOurs(site) ? "Your website is in our style, and changes with it. " : "Your website has a look of its own. To use our style there, choose it as the design. "}
            <Link href="/website">Go to your website</Link>
          </p>
        )}
      </div>

      <div className={styles.trays}>
        <StyleCharis style={draft} chosen={style !== null || Object.keys(picks).length > 0} tryOn={pick} />
        <Tray title="Ready-made styles" className={styles.layouts}>
          {COMBOS.map(({ title, style: combo }) => (
            <Choice key={title} on={PARTS.every((part) => same(combo, draft, part))} pick={() => pick(combo)}>
              {/* Drawn as a little card, all three parts at once, so it is not taken for another set of colours. */}
              <LayoutPicture layout={combo.layout} palette={paletteOf(combo)} font={familyOf(LETTERING[combo.lettering].heading)} />
              {title}
            </Choice>
          ))}
        </Tray>

        <Tray title="Colours" className={styles.colours}>
          {COLOUR_IDS.map((id) => (
            <Choice key={id} on={draft.colours === id} pick={() => pick({ colours: id })}>
              <Swatch palette={COLOURS[id]} />
              {COLOURS[id].title}
            </Choice>
          ))}
          <Choice on={own !== null} pick={() => own || pick({ colours: { main: palette.accent, second: palette.line } })}>
            <Swatch palette={own ? palette : { ground: "#ffffff", line: "#d8d2c6", accent: "#57534e" }} />
            Our own
          </Choice>
        </Tray>
        {own && (
          <div className={styles.own}>
            <label>
              <input type="color" value={own.main} onChange={(e) => pick({ colours: { ...own, main: e.target.value } })} />
              Main colour
            </label>
            <label>
              <input type="color" value={own.second} onChange={(e) => pick({ colours: { ...own, second: e.target.value } })} />
              Second colour
            </label>
            <p className={styles.note}>
              Such as a dress and a ribbon. {palette.accent === own.main ? "The second is for lines and shapes." : "Your main colour is a little darker where it is used for words, so they can be read."}
            </p>
          </div>
        )}

        <Tray title="Lettering" className={styles.lettering}>
          {LETTERING_IDS.map((id) => (
            <Choice key={id} on={draft.lettering === id} pick={() => pick({ lettering: id })}>
              <span aria-hidden className={styles.sample} style={{ fontFamily: `"${familyOf(LETTERING[id].heading)}"` }}>
                Mr &amp; Mrs
              </span>
              {LETTERING[id].title}
            </Choice>
          ))}
        </Tray>

        <Tray title="Layout" className={styles.layouts}>
          {LOOKS.map((id) => (
            <Choice key={id} on={draft.layout === id} pick={() => pick({ layout: id })}>
              <LayoutPicture layout={id} />
              {LOOK_NAMES[id]}
            </Choice>
          ))}
        </Tray>
      </div>
    </div>
  );
}

const Tray = ({ title, className, children }: { title: string; className: string | undefined; children: ReactNode }) => (
  <section role="group" aria-label={title}>
    <h3 className={styles.title}>{title}</h3>
    <div className={className}>{children}</div>
  </section>
);

/** A layout as a little card: of grey lines for names, or of a whole style, its names in its own lettering and colours. */
function LayoutPicture({ layout, palette, font }: { layout: Look; palette?: Palette; font?: string }) {
  const lines = (x: number) => [
    [20, 26, 3],
    [30, 16, 1.5],
    [36, 20, 1.5],
  ]
    .slice(font ? 1 : 0)
    .map(([y, length, width]) => <path key={y} d={`M${x || 23 - length! / 2} ${y}h${length}`} stroke="currentColor" strokeWidth={width} />);
  return (
    <svg viewBox="0 0 46 62" aria-hidden className={styles.picture} style={palette && { background: palette.ground, color: palette.accent }}>
      {layout === "classic" && (
        <g fill="none" stroke="currentColor">
          <rect x="4" y="4" width="38" height="54" />
          <rect x="6.5" y="6.5" width="33" height="49" strokeWidth=".6" />
        </g>
      )}
      {layout === "modern" && <path d="M0 0h7v62H0z" fill="currentColor" />}
      {layout === "script" && <path d="M5 58V23a18 18 0 0 1 36 0v35z" fill="none" stroke="currentColor" />}
      {layout === "banded" && <path d="M0 0h46v10H0zM0 59h46v3H0z" fill="currentColor" />}
      {layout === "corners" && <path d="M5 16V5h11M30 5h11v11M41 46v11H30M16 57H5V46" fill="none" stroke="currentColor" />}
      {lines(layout === "modern" ? 13 : 0)}
      {font && (
        <text x={layout === "modern" ? 26 : 23} y="28" textAnchor="middle" fontSize="11" fill="currentColor" style={{ fontFamily: `"${font}"` }}>
          A&amp;B
        </text>
      )}
    </svg>
  );
}
