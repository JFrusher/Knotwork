import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Answer, Badges, BUTTON, Closing, Hero, LINK, List, ON_DARK, Overlap, PlainAnswers, Story } from "@/components/marketing/Landing";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  title: "Free software for wedding planners",
  description:
    "Every client's wedding in one list, what needs you now, private notes and fees, and a library you reuse. Free.",
  alternates: { canonical: "/planners" },
};

const START = `/login?next=${encodeURIComponent("/weddings")}`;
/** The three colours of the printed planner pack. */
const GREEN = "bg-[#183c33]";
const PLUM = "bg-[#5e2a44]";
const NAVY = "bg-[#1f315c]";

const STORY = [
  ["An enquiry", "Note who asked, their date and your fee. Publish your own page and enquiries land in your list."],
  ["A yes", "Send a quote they accept by typing their name. Start their wedding and invite them."],
  ["Planning", "Seat the room to scale. Ask short questions, offer priced choices, keep files and suppliers."],
  ["The week of", "Email their week in one tap. Place cards print with table numbers already filled in."],
  ["After", "Send your thank-you, ask for a review and tidy them off your list. Keep the room for next time."],
] as const;

/**
 * For wedding planners deciding whether to run their clients on Knotwork.
 * Outside the app, like /charis; the door in is /weddings, which starts no
 * wedding of the planner's own. Claims only what a planner can do today.
 */
export default function PlannersPage() {
  return (
    <main className="text-slate">
      <Hero colour={GREEN} level={1} title="The whole wedding, drawn on one plan." lead="Free for wedding planners. You and your couple work in the same guest list, room and running order.">
        <p className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={START} className={BUTTON}>
            Start your first client
          </Link>
          <Link href="/" className={`${ON_DARK} inline-flex min-h-11 items-center`}>
            Look round an example first
          </Link>
        </p>
      </Hero>

      <Overlap>
        <figure>
          <div className="rounded-lg bg-[#f9f7f2] p-2 shadow-2xl">
            <Image
              src="/planners/room.webp"
              width={1080}
              height={640}
              priority
              sizes="(min-width: 896px) 880px, 100vw"
              alt="A seating plan: the top table and ten round tables with guests seated."
              className="h-auto w-full"
            />
          </div>
          <figcaption className="mt-3 text-sm">A real room from the built-in example wedding, with made-up guests.</figcaption>
        </figure>
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <List title="With the couple" items={["A floor plan drawn to scale, guests seated on it", "Place cards that already know the table", "Short questions and two or three priced choices", "Their week, emailed in one tap"]} />
          <Image
            src="/planners/cards.webp"
            width={635}
            height={899}
            sizes="(min-width: 768px) 400px, 100vw"
            alt="A sheet of printed place cards, each with a guest's name and table."
            className="h-64 w-full rounded-lg object-cover object-top shadow-lg"
          />
        </div>
      </Overlap>

      <Hero colour={PLUM} level={2} title="Every couple has a place at your table." lead="Keep your clients, quotes and files in one list, and see what needs you across every wedding." />

      <Overlap>
        <figure>
          <Image
            src="/planners/weddings.webp"
            width={1200}
            height={1250}
            sizes="(min-width: 896px) 880px, 100vw"
            alt="The Your weddings page: what needs the planner now, above each client's wedding."
            className="h-96 w-full rounded-lg object-cover object-top shadow-2xl"
          />
          <figcaption className="mt-3 text-sm">The real screen, with made-up couples.</figcaption>
        </figure>
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <List title="Your business" items={["Enquiries, private notes, fees and to-dos", "Quotes and invoices; clients accept from a link", "Your own public page, taking enquiries", "Contracts and files, private until you share"]} />
          <List title="Every wedding after" items={["Reuse rooms, card designs and running orders", "Your usual jobs, dated from each wedding", "Suppliers rated, with their price lists"]} />
        </div>
      </Overlap>

      <Hero colour={NAVY} level={2} title="From first enquiry to thank-you note." lead="One client, start to finish. No paid tier, no ads, nothing locked." />

      <Overlap>
        <Story ink="text-[#1f315c]" steps={STORY} />
      </Overlap>

      <div className="mx-auto max-w-4xl px-4 pb-14 sm:px-8">
        <PlainAnswers>
          <Answer question="Whose data is it?">
            The couple can see who has access, and can remove you or an assistant at any time. Weddings are encrypted at rest and closed to
            other accounts, but Jacob runs the database, so he could read one. The{" "}
            <Link href="/privacy" className={LINK}>
              privacy policy
            </Link>{" "}
            says how it is kept.
          </Answer>
          <Answer question="Can my team help?">Yes. An assistant can read and edit a wedding as you do, and invite nobody.</Answer>
        </PlainAnswers>

        <h2 className="mb-4 mt-14 font-display text-3xl text-charcoal">Send couples your own link</h2>
        <div className="space-y-3">
          <p>
            Give your couples a link that starts them on Knotwork and tells us you sent them. Add your business name at the end, in lower
            case with dashes, and it is counted as yours:
          </p>
          <p>
            <code className="break-all rounded bg-charcoal/5 px-1.5 py-0.5 text-sm text-charcoal">
              {siteUrl()}/?utm_source=planner&amp;utm_medium=referral&amp;utm_campaign=your-business-name
            </code>
          </p>
          <p>Only the name in the link is counted, as a visit. Nothing about the couple is sent to anyone.</p>
        </div>
        <Badges who="planner">Link whichever you use to your own link above, or to your public page. There are four colours, and a picture for your socials.</Badges>
      </div>

      <Closing colour={GREEN} title="Try it with one couple. It’s free." lead="Name the couple, send their invite link, and plan together.">
        <Link href={START} className={BUTTON}>
          Start your first client
        </Link>
        <p className="mt-6">
          <Link href="/" className={`${ON_DARK} inline-flex min-h-11 items-center text-sm`}>
            Planning your own wedding?
          </Link>
        </p>
      </Closing>
    </main>
  );
}
