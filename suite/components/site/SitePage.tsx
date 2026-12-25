import type { CSSProperties, ReactNode } from "react";
import { longDate } from "@/lib/dates";
import type { SiteView, SiteViewSection } from "@/lib/site/view";
import styles from "./site.module.css";

/**
 * The couple's website, in one of its three looks or in their own style. The same markup for all of
 * them: a look is only colours, type and frames, in `site.module.css`.
 *
 * `photo` is the cover photo as an address this browser can draw, and `reply`
 * and `seats` what stand in those sections: the form and seat finder for a
 * guest, a note for the couple.
 *
 * `controls` is the builder's: what goes above each section to edit it. With it
 * the headings sit a level down, under the page's own, and a section with
 * nothing in it is shown with a note; without it, as guests have it, it is not.
 */
interface SitePageProps {
  view: SiteView;
  photo: string | null;
  reply: ReactNode;
  seats: ReactNode;
  controls?: (section: SiteViewSection) => ReactNode;
  /** The couple trying their page as a guest: `controls` is there only for the heading levels. */
  trial?: boolean;
}

/** Where a seat QR code lands a guest. */
export const SEATS_ANCHOR = "find-your-seat";

const REPLY_ID = "reply";

/** Classic sits on cards over a deeper page; the others are the page, with every other part tinted. */
function inStyle({ look, style }: SiteView): CSSProperties | undefined {
  if (!style) return undefined;
  const { ground, panel, text, quiet, accent, line } = style.palette;
  const pages = look === "classic" ? { "--ground": panel, "--panel": ground, "--panel-alt": ground } : { "--ground": ground, "--panel": ground, "--panel-alt": panel };
  return { ...pages, "--ink": text, "--soft": quiet, "--line": line, "--accent": accent, "--band": accent } as CSSProperties;
}

export function SitePage({ view, photo, reply, seats, controls, trial }: SitePageProps) {
  const Names = controls ? "h2" : "h1";
  return (
    <div className={styles.site} data-look={view.look} data-lettering={view.style?.lettering} style={inStyle(view)}>
      <header className={styles.cover}>
        {/* A blob from this browser, already the size it is drawn at: nothing for next/image to do. */}
        {photo ? <img src={photo} alt="Cover photo" className={styles.photo} /> : null}
        <Names className={styles.names}>{view.names || "Your names"}</Names>
        <p>
          {view.date ? <span className="block">{longDate(view.date, view.words)}</span> : null}
          {view.venue ? <span className="block">{view.venue}</span> : null}
        </p>
        {(!controls || trial) && view.sections.some((section) => section.id === "reply" && !section.empty) ? (
          // Not a link to an anchor: the key that unseals this page is in the address after the #.
          <button type="button" className={styles.button} onClick={() => document.getElementById(REPLY_ID)?.focus()}>
            Reply
          </button>
        ) : null}
      </header>
      {view.sections
        .filter((section) => controls || !section.empty)
        .map((section) => (
          <SiteSection key={section.id} section={section} reply={reply} seats={seats} controls={controls} />
        ))}
    </div>
  );
}

function SiteSection({ section, reply, seats, controls }: { section: SiteViewSection; reply: ReactNode; seats: ReactNode; controls: ((section: SiteViewSection) => ReactNode) | undefined }) {
  const Heading = controls ? "h3" : "h2";
  const Title = controls ? "h4" : "h3";
  return (
    <section
      className={styles.section}
      id={section.id === "seats" ? SEATS_ANCHOR : section.id === "reply" ? REPLY_ID : undefined}
      tabIndex={section.id === "reply" ? -1 : undefined}
    >
      {controls?.(section)}
      <div className={styles.body}>
        <Heading className={styles.heading}>{section.heading}</Heading>
        {section.text ? <p className={styles.text}>{section.text}</p> : null}
        {section.items.length > 0 ? (
          <ul className={section.id === "day" ? styles.day : styles.items}>
            {section.items.map((item, index) => (
              <li key={index}>
                {item.time ? <span className={styles.time}>{item.time}</span> : null}
                <div>
                  {item.title ? <Title className={styles.title}>{item.title}</Title> : null}
                  {item.text ? <p className={styles.text}>{item.text}</p> : null}
                  {item.link ? (
                    <a href={item.link} target="_blank" rel="noreferrer">
                      {item.title ? `${item.title}’s website` : "Website"}
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {section.button ? (
          <a className={styles.button} href={section.button.href} target="_blank" rel="noreferrer">
            {section.button.label}
          </a>
        ) : null}
        {section.id === "reply" ? reply : null}
        {section.id === "seats" ? seats : null}
        {section.empty ? <p className={styles.hint}>Nothing here yet, so guests won’t see this section.</p> : null}
      </div>
    </section>
  );
}

/** A note to the couple where guests would have something else. */
export const SiteHint = ({ children }: { children: ReactNode }) => <p className={styles.hint}>{children}</p>;

/** The reply form's own sheet: plain, so its fields read the same in every look. */
export const SiteReplySheet = ({ children }: { children: ReactNode }) => <div className={`guest ${styles.reply}`}>{children}</div>;

/** Where the seat finder sits, in the site's own colours and lettering. */
export const SiteSeatsSheet = ({ children }: { children: ReactNode }) => <div className={styles.seats}>{children}</div>;
