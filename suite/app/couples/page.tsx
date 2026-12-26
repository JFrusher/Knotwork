import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Answer, BUTTON, Closing, Hero, LINK, List, ON_DARK, Overlap, PlainAnswers, Story } from "@/components/marketing/Landing";

export const metadata: Metadata = {
  title: "Free wedding planner for couples",
  description:
    "A seating plan you can see, place cards that know the table, and a day that moves together. Free, with no account needed to start.",
  alternates: { canonical: "/couples" },
};

const CLAY = "bg-[#7a3b2e]";
const GREEN = "bg-[#183c33]";
const NAVY = "bg-[#1f315c]";

const STORY = [
  ["Your list", "Type your guests or bring your spreadsheet."],
  ["Replies", "Send a reply link. Answers, food and addresses fill themselves in."],
  ["The room", "Draw it to scale and seat everyone. Seating warns you about clashes."],
  ["Printing", "Invitations, place cards, table numbers and the seating chart, from the same list."],
  ["The day", "Give helpers and suppliers their own link. It updates when you change the plan."],
] as const;

/** For couples arriving from a flyer or a search. The front page is the app itself. */
export default function CouplesPage() {
  return (
    <main className="text-slate">
      <Hero colour={CLAY} level={1} title="A seating plan you can see, not an Excel sheet." lead="Free for couples. No account needed to start.">
        <p className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/" className={BUTTON}>
            Start your wedding
          </Link>
          <Link href="/seating-chart-maker" className={`${ON_DARK} inline-flex min-h-11 items-center`}>
            About the seating plan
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
          <List title="Everything agrees" items={["Seat a guest and their place card knows the table", "Move the ceremony and the rest of the day moves", "One guest list for replies, seats, food and thank-yous"]} />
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

      <Hero colour={GREEN} level={2} title="Your guests get a link, not a login." lead="Replies, your own wedding website and each guest’s seat, on their phone." />

      <Overlap>
        <div className="grid gap-8 rounded-lg bg-white p-6 shadow-2xl sm:p-8 md:grid-cols-2">
          <List title="For guests" items={["Reply for the whole household at once", "A wedding website with the day’s details", "Find their seat on the day"]} />
          <List title="For the people helping" items={["Helpers see their own jobs and tick them off", "Suppliers see their timings and confirm", "A planner can work in your wedding with you"]} />
        </div>
        <p className="mt-3 text-sm">Links are published from a free account.</p>
      </Overlap>

      <Hero colour={NAVY} level={2} title="From first name to last thank-you." lead="Free for good: no ads, no paid tier, no upsell." />

      <Overlap>
        <Story ink="text-[#1f315c]" steps={STORY} />
      </Overlap>

      <div className="mx-auto max-w-4xl px-4 pb-14 sm:px-8">
        <PlainAnswers>
          <Answer question="Do I need an account?">
            No. Your wedding stays in your browser. A free account keeps it on all your devices and lets your partner share it.
          </Answer>
          <Answer question="Whose data is it?">
            Yours, and you can take it away as a file at any time. The{" "}
            <Link href="/privacy" className={LINK}>
              privacy policy
            </Link>{" "}
            says how it is kept.
          </Answer>
        </PlainAnswers>
      </div>

      <Closing colour={CLAY} title="Start with your guest list." lead="Or look round a finished wedding first.">
        <Link href="/" className={BUTTON}>
          Start your wedding
        </Link>
      </Closing>
    </main>
  );
}
