import type { Metadata } from "next";
import Link from "next/link";
import { KO_FI_URL } from "@/lib/support";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  title: "Knotwork for wedding planners",
  description:
    "Every client's wedding in one list, how each one stands, a library you reuse, and assistants who can edit. Free.",
  alternates: { canonical: "/planners" },
};

const BUTTON = "inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 text-sm text-charcoal transition hover:bg-gold/25";

/**
 * For wedding planners deciding whether to run their clients on Knotwork.
 * Outside the app, like /charis; the door in is /weddings, which starts no
 * wedding of the planner's own.
 */
export default function PlannersPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
      <h1 className="text-3xl">Knotwork for wedding planners</h1>
      <p className="mt-2 text-slate">Every client&rsquo;s wedding, one account, and the couple working in it with you.</p>

      <p className="mt-8 text-slate">
        Knotwork is the guest list, seating plan, running order, jobs on the day, money and checklist for a
        wedding, in one place. Couples use it on their own. Planners use the same thing for every client, with
        the couple invited in, so there is one plan and nobody keeps a copy.
      </p>

      <p className="mt-6 flex flex-wrap items-center gap-3">
        <Link href={`/login?next=${encodeURIComponent("/weddings")}`} className={BUTTON}>
          Sign in as a planner
        </Link>
        <Link href="/" className="text-sm text-slate underline underline-offset-2">
          Or look round the example wedding first
        </Link>
      </p>

      <Section title="All your clients, and how each one stands">
        <p>
          Your Weddings page lists every wedding you are on. Each shows its date, how much is left to do, the one
          thing to do next, and what is still to pay the suppliers. Open one and you are in the full plan.
        </p>
        <p>
          Start a client&rsquo;s wedding yourself, then invite the couple. The invite is a link that works once,
          for 14 days. They see and change the same plan you do, from their own phones.
        </p>
      </Section>

      <Section title="Your assistants">
        <p>
          Add the people who work with you. An assistant can read and edit the wedding as you do, and invite
          nobody. The couple can see everyone who has access, and can remove you or an assistant at any time.
        </p>
      </Section>

      <Section title="A library you reuse">
        <p>
          Keep what works and use it again: card designs, rooms, running orders, checklists, a ceremony&rsquo;s
          order, boxes and bar settings. Nothing personal goes in, so no guests, no dates and no suppliers&rsquo;
          names or numbers. The library is yours alone.
        </p>
      </Section>

      <Section title="The day itself">
        <p>
          Each supplier gets a link to their own call sheet: their jobs and the parts of the day tagged for them,
          and nobody else&rsquo;s. Each helper gets theirs, with the running order, their jobs and the group
          photos, and can tick a job done on the day for everyone to see. The binder prints the lot.
        </p>
      </Section>

      <Section title="Send couples your own link">
        <p>
          Give your couples a link that starts them on Knotwork and tells us you sent them. Add your business
          name at the end, in lower case with dashes, and it is counted as yours:
        </p>
        <p>
          <code className="break-all rounded bg-charcoal/5 px-1.5 py-0.5 text-sm text-charcoal">
            {siteUrl()}/?utm_source=planner&amp;utm_medium=referral&amp;utm_campaign=your-business-name
          </code>
        </p>
        <p>
          Only the name in the link is counted, as a visit. Nothing about the couple is sent to anyone.
        </p>
      </Section>

      <Section title="What it costs">
        <p>
          Nothing. There is no paid tier and nothing locked. If Knotwork earns its place in your business, you
          can{" "}
          <a href={KO_FI_URL} className="underline underline-offset-2">
            leave a tip
          </a>
          .
        </p>
        <p>
          Read how the couple&rsquo;s data is kept in the{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            privacy policy
          </Link>
          .
        </p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl">{title}</h2>
      <div className="mt-3 space-y-3 text-slate">{children}</div>
    </section>
  );
}
