import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { KO_FI_URL } from "@/lib/support";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  title: "Free software for wedding planners",
  description:
    "Every client's wedding in one list, what needs you now, private notes and fees, and a library you reuse. Free.",
  alternates: { canonical: "/planners" },
};

const START = `/login?next=${encodeURIComponent("/weddings")}`;
const LINK = "text-charcoal underline decoration-gold underline-offset-4 hover:decoration-charcoal";
const ON_DARK = "text-parchment underline decoration-gold underline-offset-4 hover:decoration-parchment";
const BUTTON =
  "inline-flex min-h-12 items-center justify-center rounded bg-parchment px-5 py-2.5 font-medium text-charcoal transition hover:bg-stone";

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
        <ol className="rounded-lg bg-white p-6 shadow-2xl sm:p-8">
          {STORY.map(([when, what]) => (
            <li key={when} className="relative grid gap-1 border-l-2 border-[#1f315c] pb-6 pl-6 last:pb-0 sm:grid-cols-[11rem_1fr]">
              <span aria-hidden className="absolute -left-[9px] top-1 size-4 rounded-full border-[3px] border-[#1f315c] bg-white" />
              <h3 className="font-display text-xl text-[#1f315c]">{when}</h3>
              <p>{what}</p>
            </li>
          ))}
        </ol>
      </Overlap>

      <div className="mx-auto max-w-4xl px-4 pb-14 sm:px-8">
        <h2 className="mb-6 font-display text-3xl text-charcoal">Plain answers</h2>
        <dl className="grid gap-6 md:grid-cols-2">
          <Answer question="What does it cost?">
            Nothing. If Knotwork earns its place in your business, you can{" "}
            <a href={KO_FI_URL} className={LINK}>
              leave a tip
            </a>
            .
          </Answer>
          <Answer question="Who runs it?">
            One person, Jacob. It is not a company, and there is no written data agreement or promised uptime.
          </Answer>
          <Answer question="Whose data is it?">
            The couple can see who has access, and can remove you or an assistant at any time. Weddings are encrypted at rest and closed to
            other accounts, but Jacob runs the database, so he could read one. The{" "}
            <Link href="/privacy" className={LINK}>
              privacy policy
            </Link>{" "}
            says how it is kept.
          </Answer>
          <Answer question="Can my team help?">Yes. An assistant can read and edit a wedding as you do, and invite nobody.</Answer>
        </dl>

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
      </div>

      <div className={`${GREEN} px-4 py-16 text-center text-parchment`}>
        <h2 className="mb-4 font-display text-3xl text-parchment">Try it with one couple. It’s free.</h2>
        <p className="mb-7">Name the couple, send their invite link, and plan together.</p>
        <Link href={START} className={BUTTON}>
          Start your first client
        </Link>
        <p className="mt-6">
          <Link href="/" className={`${ON_DARK} inline-flex min-h-11 items-center text-sm`}>
            Planning your own wedding?
          </Link>
        </p>
      </div>
    </main>
  );
}

/** A band of one colour with its headline; the block after it rides up into it. */
function Hero({ colour, level, title, lead, children }: { colour: string; level: 1 | 2; title: string; lead: string; children?: React.ReactNode }) {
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

function Overlap({ children }: { children: React.ReactNode }) {
  return <div className="relative mx-auto -mt-24 max-w-4xl px-4 pb-14 sm:px-8">{children}</div>;
}

function List({ title, items }: { title: string; items: string[] }) {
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

function Answer({ question, children }: { question: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="mb-1 font-display text-xl text-charcoal">{question}</dt>
      <dd>{children}</dd>
    </div>
  );
}
