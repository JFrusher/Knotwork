import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Answer, Badges, BUTTON, Closing, Hero, LINK, List, ON_DARK, Overlap, PlainAnswers, Story } from "@/components/marketing/Landing";
import { PRIMARY_ACTION } from "@/components/ui/actions";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  title: "Your wedding day brief on one link",
  description:
    "For caterers, florists, photographers and bands: arrival time, your jobs, the running order and the numbers you need, on a link that stays up to date. Free, no account.",
  alternates: { canonical: "/suppliers" },
};

const NAVY = "bg-[#1f315c]";
const GREEN = "bg-[#183c33]";
const PLUM = "bg-[#5e2a44]";

const STORY = [
  ["They send it", "The couple or their planner makes a link for you and chooses what goes on it."],
  ["You open it", "On your phone, with no app and no account. Arrival time first."],
  ["You confirm", "One button tells them you have it, and when."],
  ["Plans change", "The same link shows the new version, and says if it has changed since you confirmed."],
  ["The day", "Add your parts of it to your calendar."],
] as const;

/** For caterers, florists, photographers, bands and the rest. They never sign up: the couple sends the link. */
export default function SuppliersPage() {
  const ask = `Could you send me my Knotwork link for your wedding? It shows my arrival time, jobs and timings, and updates itself. ${siteUrl()}/suppliers`;
  const mail = `mailto:?subject=${encodeURIComponent("Our timings for your wedding")}&body=${encodeURIComponent(ask)}`;
  return (
    <main className="text-slate">
      <Hero colour={PLUM} level={1} title="The latest plan, not last month’s PDF." lead="Free for wedding suppliers. Your arrival time, your jobs and the running order, on one link.">
        <p className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href={mail} className={BUTTON}>
            Ask a couple for your link
          </a>
          <Link href="/" className={`${ON_DARK} inline-flex min-h-11 items-center`}>
            Look round an example wedding
          </Link>
        </p>
      </Hero>

      <Overlap>
        <figure>
          <Image
            src="/suppliers/sheet.webp"
            width={1200}
            height={975}
            priority
            sizes="(min-width: 896px) 880px, 100vw"
            alt="A supplier's call sheet: arrival time, their jobs and the parts of the day they are in."
            className="h-auto w-full rounded-lg shadow-2xl"
          />
          <figcaption className="mt-3 text-sm">The real screen, for a made-up wedding.</figcaption>
        </figure>
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <List title="Always on it" items={["When to arrive, and who is named", "Your jobs, and the parts of the day you are in", "What is due before the day", "Add it all to your calendar"]} />
          <List title="If the couple ticks it" items={["How many guests, how many children, and main courses", "Diets counted by table, with no guest named", "The room plan", "The whole running order"]} />
        </div>
      </Overlap>

      <Hero colour={NAVY} level={2} title="Numbers you can cook and set up from." lead="Counts come straight from the couple’s guest list and seating plan." />

      <Overlap>
        <figure>
          <Image
            src="/suppliers/numbers.webp"
            width={1200}
            height={1425}
            sizes="(min-width: 896px) 880px, 100vw"
            alt="A caterer's sheet: guest numbers, main courses and diets counted by table."
            className="h-auto w-full rounded-lg shadow-2xl"
          />
          <figcaption className="mt-3 text-sm">A guest with two needs is counted under both. Check allergies with whoever sent the link.</figcaption>
        </figure>
      </Overlap>

      <Hero colour={GREEN} level={2} title="From booked to the last dance." lead="Nothing to install and nothing to pay." />

      <Overlap>
        <Story ink="text-[#183c33]" steps={STORY} />
      </Overlap>

      <div className="mx-auto max-w-4xl px-4 pb-14 sm:px-8">
        <PlainAnswers>
          <Answer question="Do I need an account?">No. The link is all you need. Anyone holding the whole link can read it, so pass it on only to your own team.</Answer>
          <Answer question="Who can read my sheet?">
            The part of the link after the # unlocks it. A copy is kept with the couple’s account, so their devices can keep your sheet up to date, which means whoever runs the server could read it. The{" "}
            <Link href="/privacy" className={LINK}>
              privacy policy
            </Link>{" "}
            says what is kept.
          </Answer>
        </PlainAnswers>

        <section className="mt-14">
          <h2 className="mb-4 font-display text-3xl text-charcoal">Make your supplier card</h2>
          <p className="mb-6">Your details and what you need on the day, on one link. Couples add it to their wedding in one tap. Free, with an account.</p>
          <Link href="/supplier/card" className={PRIMARY_ACTION}>
            Make your card
          </Link>
        </section>

        <Badges who="supplier">Publish your card, then point these pictures at its link.</Badges>
      </div>

      <Closing colour={PLUM} title="Booked for a wedding?" lead="Ask the couple for your link.">
        <a href={mail} className={BUTTON}>
          Ask a couple for your link
        </a>
      </Closing>
    </main>
  );
}
