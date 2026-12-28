import Image from "next/image";
import { PRIMARY_ACTION } from "@/components/ui/actions";
import { KO_FI_URL } from "@/lib/support";

/** The pieces the pages for planners, venues, suppliers and couples share. */

export const LINK = "text-charcoal underline decoration-gold underline-offset-4 hover:decoration-charcoal";
export const ON_DARK = "text-parchment underline decoration-gold underline-offset-4 hover:decoration-parchment";
export const BUTTON =
  "inline-flex min-h-12 items-center justify-center rounded bg-parchment px-5 py-2.5 font-medium text-charcoal transition hover:bg-stone";

/** A band of one colour with its headline; the block after it rides up into it. */
export function Hero({ colour, level, title, lead, children }: { colour: string; level: 1 | 2; title: string; lead: string; children?: React.ReactNode }) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className={`${colour} px-4 pb-32 pt-12 text-parchment sm:px-8 sm:pt-16`}>
      <div className="mx-auto max-w-4xl">
        {level === 1 ? <p className="mb-8 font-display text-2xl">Knotwork</p> : null}
        <Heading className="max-w-2xl font-display text-4xl leading-[1.1] text-parchment sm:text-6xl">{title}</Heading>
        <p className="mt-5 max-w-xl text-lg leading-relaxed">{lead}</p>
        {children}
      </div>
    </div>
  );
}

export function Overlap({ children }: { children: React.ReactNode }) {
  return <div className="relative mx-auto -mt-24 max-w-4xl px-4 pb-14 sm:px-8">{children}</div>;
}

export function List({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h2 className="mb-3 border-t-2 border-gold pt-3 font-display text-2xl text-charcoal">{title}</h2>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

/** Steps down a line, in the colour of the band above it. */
export function Story({ ink, steps }: { ink: string; steps: readonly (readonly [string, string])[] }) {
  return (
    <ol className={`${ink} rounded-lg bg-white p-6 shadow-2xl sm:p-8`}>
      {steps.map(([when, what]) => (
        <li key={when} className="relative grid gap-1 border-l-2 border-current pb-6 pl-6 last:pb-0 sm:grid-cols-[11rem_1fr]">
          <span aria-hidden className="absolute -left-[9px] top-1 size-4 rounded-full border-[3px] border-current bg-white" />
          <h3 className="font-display text-xl text-current">{when}</h3>
          <p className="text-slate">{what}</p>
        </li>
      ))}
    </ol>
  );
}

export function Answer({ question, children }: { question: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="mb-1 font-display text-xl text-charcoal">{question}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The two answers that are the same for everyone, then whatever else this reader asks. */
export function PlainAnswers({ children }: { children: React.ReactNode }) {
  return (
    <>
      <h2 className="mb-6 font-display text-3xl text-charcoal">Plain answers</h2>
      <dl className="grid gap-6 md:grid-cols-2">
        <Answer question="What does it cost?">
          Nothing. If Knotwork earns its place, you can{" "}
          <a href={KO_FI_URL} className={LINK}>
            leave a tip
          </a>
          .
        </Answer>
        <Answer question="Who runs it?">
          One person, Jacob. It is not a company, and there is no written data agreement or promised uptime.
        </Answer>
        {children}
      </dl>
    </>
  );
}

const BADGES = {
  venue: { button: 775, words: "Plan your tables in our room" },
  planner: { button: 748, words: "Plan your wedding with us" },
  supplier: { button: 711, words: "Add us to your wedding" },
} as const;

/** Pictures a business can put on its own site. It hosts the files, so its visitors never call Knotwork. */
export function Badges({ who, children }: { who: keyof typeof BADGES; children: React.ReactNode }) {
  const { button, words } = BADGES[who];
  return (
    <section className="mt-14">
      <h2 className="mb-4 font-display text-3xl text-charcoal">Put us on your website</h2>
      <p className="mb-6">{children}</p>
      <div className="flex flex-wrap items-center gap-6">
        <Image src={`/badges/${who}-seal.png`} width={600} height={600} sizes="200px" alt={`Table badge: ${words}, on Knotwork`} className="size-48" />
        <Image src={`/badges/${who}-place-card.png`} width={640} height={380} sizes="260px" alt={`Place card badge: ${words}, on Knotwork`} className="h-auto w-64 border border-charcoal/10" />
      </div>
      <Image src={`/badges/${who}-button.png`} width={button} height={96} sizes="400px" alt={`Button: ${words} on Knotwork`} className="mt-6 h-auto w-full max-w-sm" />
      <a href={`/badges/knotwork-${who}-badges.zip`} download className={`${PRIMARY_ACTION} mt-6`}>
        Download the badges
      </a>
    </section>
  );
}

/** The last band: one thing to do. */
export function Closing({ colour, title, lead, children }: { colour: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className={`${colour} px-4 py-16 text-center text-parchment`}>
      <h2 className="mb-4 font-display text-3xl text-parchment">{title}</h2>
      <p className="mb-7">{lead}</p>
      {children}
    </div>
  );
}
