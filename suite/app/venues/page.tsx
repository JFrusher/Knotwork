import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Answer, Badges, BUTTON, Closing, Hero, LINK, List, ON_DARK, Overlap, PlainAnswers, Story } from "@/components/marketing/Landing";

export const metadata: Metadata = {
  title: "Free floor plans for wedding venues",
  description:
    "Send couples one link with your tables and suggested layouts. They put a layout into their own plan, and are warned if they need more tables than you have. Free.",
  alternates: { canonical: "/venues" },
};

const START = `/login?next=${encodeURIComponent("/your-venue?from=venues")}`;
const NAVY = "bg-[#1f315c]";
const GREEN = "bg-[#183c33]";
const PLUM = "bg-[#5e2a44]";

const STORY = [
  ["Draw it once", "Draw your room to scale in Seating, with your walls, doors, pillars and tables."],
  ["Keep it", "Keep the room in your library. It is kept with every chair empty."],
  ["Publish", "Add your table sizes, how many of each you have and up to six layouts. You get one link."],
  ["Send it", "Put the link in your brochure or your booking email. Couples need no account to look."],
  ["They plan", "A couple uses your layout in their own plan, and is warned if it needs more tables than you have."],
] as const;

/** For a wedding venue. Outside the app, like /planners; claims only what a venue can do today. */
export default function VenuesPage() {
  return (
    <main className="text-slate">
      <Hero colour={NAVY} level={1} title="Your room, in every couple’s plan." lead="Free for wedding venues. Send one link with your tables and your layouts, to scale.">
        <p className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={START} className={BUTTON}>
            Make your venue page
          </Link>
          <Link href="/" className={`${ON_DARK} inline-flex min-h-11 items-center`}>
            Look round an example first
          </Link>
        </p>
      </Hero>

      <Overlap>
        <figure>
          <Image
            src="/venues/link.webp"
            width={1200}
            height={1219}
            priority
            sizes="(min-width: 896px) 880px, 100vw"
            alt="A venue's page as a couple sees it: the tables it has and a suggested layout drawn to scale."
            className="h-auto w-full rounded-lg shadow-2xl"
          />
          <figcaption className="mt-3 text-sm">The real screen a couple opens, for a made-up venue.</figcaption>
        </figure>
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <List title="On your page" items={["Your venue’s name and the most guests it seats", "Each table size, its seats and how many you have", "Up to six suggested layouts, drawn to scale"]} />
          <List title="For the couple" items={["Opens on a phone, with no account", "One button puts your layout into their plan", "A warning if their plan needs more tables than you have"]} />
        </div>
      </Overlap>

      <Hero colour={GREEN} level={2} title="Fewer “will it fit?” emails." lead="Couples start from the tables you actually own, not a guess." />

      <Overlap>
        <figure>
          <Image
            src="/venues/editor.webp"
            width={1200}
            height={960}
            sizes="(min-width: 896px) 880px, 100vw"
            alt="The venue page editor: table sizes, quantities, layouts and the link for couples."
            className="h-auto w-full rounded-lg shadow-2xl"
          />
          <figcaption className="mt-3 text-sm">Where you make your page. Change it and publish again: the link stays the same.</figcaption>
        </figure>
      </Overlap>

      <Hero colour={PLUM} level={2} title="Draw it once. Send it to everyone." lead="No paid tier, no ads, nothing locked." />

      <Overlap>
        <Story ink="text-[#5e2a44]" steps={STORY} />
      </Overlap>

      <div className="mx-auto max-w-4xl px-4 pb-14 sm:px-8">
        <PlainAnswers>
          <Answer question="Do I see who my couples are?">
            No. Your page shows your own words and rooms, and nothing comes back to you from a couple’s plan.
          </Answer>
          <Answer question="Can I take it down?">
            Yes, at any time, and the link stops working. Or hide it, and the same link works when you show it again. The{" "}
            <Link href="/privacy" className={LINK}>
              privacy policy
            </Link>{" "}
            says what is kept.
          </Answer>
        </PlainAnswers>
        <Badges who="venue">Link whichever you use to your venue page. There are four colours, and a picture for your socials.</Badges>
      </div>

      <Closing colour={NAVY} title="Put your room on one link." lead="Sign in, draw the room, publish the page.">
        <Link href={START} className={BUTTON}>
          Make your venue page
        </Link>
      </Closing>
    </main>
  );
}
