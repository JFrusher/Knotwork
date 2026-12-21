import type { ReactNode } from "react";
import { longDate } from "@/lib/dates";
import type { SiteView, SiteViewSection } from "@/lib/site/view";
import { useWords } from "@/lib/words/useWords";
import styles from "./site.module.css";

/**
 * The couple's website, in one of its three looks. The same markup for all of
 * them: a look is only colours, type and frames, in `site.module.css`.
 *
 * `controls` is the builder's: what goes above each section to edit it. With it
 * the headings sit a level down, under the page's own, and a section with
 * nothing in it is shown with a note; without it, as guests have it, it is not.
 */
export function SitePage({ view, controls }: { view: SiteView; controls?: (section: SiteViewSection) => ReactNode }) {
  const words = useWords();
  const Names = controls ? "h2" : "h1";
  return (
    <div className={styles.site} data-look={view.look}>
      <header className={styles.cover}>
        <Names className={styles.names}>{view.names || "Your names"}</Names>
        <p>
          {view.date ? <span className="block">{longDate(view.date, words)}</span> : null}
          {view.venue ? <span className="block">{view.venue}</span> : null}
        </p>
      </header>
      {view.sections
        .filter((section) => controls || !section.empty)
        .map((section) => (
          <SiteSection key={section.id} section={section} controls={controls} />
        ))}
    </div>
  );
}

function SiteSection({ section, controls }: { section: SiteViewSection; controls: ((section: SiteViewSection) => ReactNode) | undefined }) {
  const Heading = controls ? "h3" : "h2";
  const Title = controls ? "h4" : "h3";
  return (
    <section className={styles.section}>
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
        {section.id === "reply" ? <p className={styles.hint}>Guests will answer here, on the form you set up in Guests.</p> : null}
        {section.empty ? <p className={styles.hint}>Nothing here yet, so guests won’t see this section.</p> : null}
      </div>
    </section>
  );
}
