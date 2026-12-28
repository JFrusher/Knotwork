import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

const description = "Free printable wedding seating plan templates: a round table plan, a table by table list and a guest list, as A4 PDFs. No sign-up.";

export const metadata: Metadata = {
  title: "Free printable wedding seating plan templates",
  description,
  alternates: { canonical: "/seating-plan-templates" },
};

/** Drawn by scripts/make-templates.mjs into public/templates. */
const TEMPLATES = [
  ["round-table-plan", "Round table plan", "Six tables of eight, with a line at every seat."],
  ["table-list", "Table by table list", "Eight tables of ten, one box each."],
  ["guest-list", "Guest list", "Names, replies, food needs and table numbers."],
] as const;

const LINK = "underline underline-offset-2 hover:text-gold";

export default function SeatingPlanTemplatesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl sm:text-4xl">Free printable wedding seating plan templates</h1>
      <p className="mt-4 max-w-2xl text-lg text-slate">Print them on A4 and fill them in with a pencil. No sign-up, no email address.</p>

      <ul className="mt-8 grid gap-6 sm:grid-cols-3">
        {TEMPLATES.map(([file, name, about]) => (
          <li key={file}>
            <Image src={`/templates/${file}.png`} width={414} height={585} alt="" className="w-full rounded border border-charcoal/15" />
            <h2 className="mt-3 text-xl text-charcoal">{name}</h2>
            <p className="text-slate">{about}</p>
            <a href={`/templates/${file}.pdf`} download className={`${LINK} inline-flex min-h-11 items-center text-charcoal`}>
              Download the {name.toLowerCase()} (PDF)
            </a>
          </li>
        ))}
      </ul>

      <section aria-labelledby="screen" className="mt-12">
        <h2 id="screen" className="text-xl text-charcoal">
          When the pencil marks pile up
        </h2>
        <p className="mt-3 max-w-2xl text-slate">
          People reply late and tables change. Paste your names into the{" "}
          <Link href="/seating-chart-maker" className={LINK}>
            free seating chart maker
          </Link>{" "}
          and move them around on screen instead.
        </p>
        <p className="mt-3 max-w-2xl text-slate">
          Would you rather type your list into a spreadsheet? Start from this{" "}
          <a href="/templates/guest-list.csv" download className={LINK}>
            blank guest list (CSV)
          </a>
          , then bring it in on the{" "}
          <Link href="/guests" className={LINK}>
            guest list page
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
