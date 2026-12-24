import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { KO_FI_URL } from "@/lib/support";
import { siteUrl } from "@/lib/env";
import { PRIMARY_ACTION, QUIET_ACTION } from "@/components/ui/actions";

export const metadata: Metadata = {
  title: "Knotwork for wedding planners",
  description:
    "Every client's wedding in one list, what needs you now, private notes and fees, and a library you reuse. Free.",
  alternates: { canonical: "/planners" },
};

const START = `/login?next=${encodeURIComponent("/weddings")}`;
const LINK = "text-charcoal underline decoration-gold underline-offset-4 hover:decoration-charcoal";

/**
 * For wedding planners deciding whether to run their clients on Knotwork.
 * Outside the app, like /charis; the door in is /weddings, which starts no
 * wedding of the planner's own. Claims only what a planner can do today.
 */
export default function PlannersPage() {
  return (
    <main className="text-slate">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/10 px-4 py-3 sm:px-8">
        <span className="font-display text-2xl text-charcoal">Knotwork</span>
        <Link href="/" className={`${LINK} inline-flex min-h-11 items-center text-sm`}>
          Planning your own wedding?
        </Link>
      </header>

      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="font-display text-4xl leading-[1.1] text-charcoal sm:text-6xl">Every couple you look after, on one page.</h1>
          <p className="mt-5 text-lg leading-relaxed sm:text-xl">
            See what needs you today. Open any wedding and you are in the same plan as the couple. Free, with no paid tier and nothing locked.
          </p>
          <p className="mt-8 flex flex-wrap gap-3">
            <Link href={START} className={PRIMARY_ACTION}>
              Start your first client
            </Link>
            <Link href="/" className={QUIET_ACTION}>
              Look round an example first
            </Link>
          </p>
        </div>
        <figure>
          <Image
            src="/planners/weddings.webp"
            width={1200}
            height={1250}
            priority
            sizes="(min-width: 1024px) 560px, 100vw"
            alt="The Your weddings page: what needs the planner now, above each client's wedding."
            className="rounded-lg border border-charcoal/10 shadow-lg"
          />
          <figcaption className="mt-3 text-xs">The real screen, with made-up couples.</figcaption>
        </figure>
      </div>

      <Band title="Monday morning, sorted" shaded>
        <Cards>
          <Card title="Needs you now">Suppliers who have not confirmed, money and tasks coming due, and your own to-dos, across every client.</Card>
          <Card title="Only you see it">Notes, your fee, commission and to-dos for each client. The couple and your assistants cannot see them.</Card>
          <Card title="Never lose an enquiry">Note who asked and when. When they say yes, start their wedding from the same record.</Card>
          <Card title="Do it once">Keep running orders, rooms, checklists and card designs, and start the next couple with them. No guests or names go into your library.</Card>
          <Card title="The whole plan">Guest list, seating, running order, jobs, money and checklist, all agreeing with each other.</Card>
          <Card title="On the day">Each supplier and helper gets a link to just their own part, with your name on it if you like. No account for them.</Card>
        </Cards>
      </Band>

      <Band title="Your first client in three steps">
        <ol className="grid gap-7 md:grid-cols-3">
          <Step n={1} title="Name the couple">Two first names, and a date if they have one.</Step>
          <Step n={2} title="Send their invite">One link that works once, for 14 days.</Step>
          <Step n={3} title="Plan together">They open it, sign in, and you are both in one plan, from your own phones.</Step>
        </ol>
      </Band>

      <Band title="Plain answers" shaded>
        <Cards>
          <Card title="What does it cost?">
            Nothing. If Knotwork earns its place in your business, you can{" "}
            <a href={KO_FI_URL} className={LINK}>
              leave a tip
            </a>
            .
          </Card>
          <Card title="Whose data is it?">
            The couple can see who has access, and can remove you or an assistant at any time. The{" "}
            <Link href="/privacy" className={LINK}>
              privacy policy
            </Link>{" "}
            says how it is kept.
          </Card>
          <Card title="Can my team help?">Yes. An assistant can read and edit a wedding as you do, and invite nobody.</Card>
        </Cards>
      </Band>

      <Band title="Send couples your own link">
        <div className="max-w-2xl space-y-3">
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
      </Band>

      <div className="px-4 py-16 text-center">
        <h2 className="mb-6 font-display text-3xl text-charcoal">Try it on one couple this week.</h2>
        <Link href={START} className={PRIMARY_ACTION}>
          Start your first client
        </Link>
      </div>
    </main>
  );
}

function Band({ title, shaded = false, children }: { title: string; shaded?: boolean; children: React.ReactNode }) {
  return (
    <section className={`px-4 py-14 sm:px-8 ${shaded ? "bg-stone" : ""}`}>
      <div className="mx-auto max-w-6xl">
        <h2 className="mb-8 font-display text-3xl text-charcoal">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function Cards({ children }: { children: React.ReactNode }) {
  return <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{children}</ul>;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="rounded-lg border border-charcoal/10 bg-parchment p-6">
      <h3 className="mb-2 font-display text-xl text-charcoal">{title}</h3>
      <p>{children}</p>
    </li>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="border-t-2 border-gold pt-4">
      <span aria-hidden className="font-display text-3xl text-charcoal">{n}</span>
      <h3 className="font-display text-xl text-charcoal">{title}</h3>
      <p className="mt-1">{children}</p>
    </li>
  );
}
