import type { Metadata } from "next";
import { CONTROLLER } from "@/lib/legal";
import { Clip, Count, Gates, Rope, Seating, Sync } from "./demos";

const title = `${CONTROLLER.name}: portfolio`;
const description = "What I learned building Knotwork, a live wedding planning app: full-stack work, automatic seating, live sync and agentic coding with guardrails.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/portfolio" },
};

const REPO = "https://github.com/JFrusher/Knotwork";
const LINKEDIN = "https://www.linkedin.com/in/jacob-frusher-44333124b";
const BUTTON = "inline-flex min-h-11 items-center rounded-md border border-gold px-4 font-bold";

/** Counted from the repository in December 2026. */
const FIGURES = [
  [972, "commits since August 2026"],
  [401, "merged pull requests"],
  [592, "test files"],
  [70, "database migrations"],
] as const;

const SCORES = [["Packed start", 3793], ["Solver as it ships", 3815], ["Household moves", 3844], ["10× the search", 3832]] as const;

function Story({ title, show, flip = false, children }: { title: string; show: React.ReactNode; flip?: boolean; children: React.ReactNode }) {
  return (
    <section className="border-b border-charcoal/10 py-16">
      <div className="mx-auto grid max-w-5xl items-start gap-12 px-5 md:grid-cols-2">
        <div>
          <h2 className="mb-5 text-3xl text-balance">{title}</h2>
          {children}
        </div>
        <div className={`min-w-0 rounded-2xl border border-charcoal/10 bg-white p-4 shadow-xl ${flip ? "md:order-first" : ""}`}>{show}</div>
      </div>
    </section>
  );
}

const Part = ({ heading, children }: { heading: string; children: React.ReactNode }) => (
  <>
    <h3 className="mt-5 text-lg">{heading}</h3>
    <p>{children}</p>
  </>
);

/** Not linked from the app: couples came to plan a wedding. It is in the sitemap, so a search for the name finds it. */
export default function Portfolio() {
  return (
    <main>
      <header className="overflow-hidden bg-charcoal text-stone">
        <Rope
          actions={
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#stories" className={`${BUTTON} bg-gold text-charcoal`}>Read the three stories</a>
              <a href="https://github.com/JFrusher" className={BUTTON}>GitHub</a>
              <a href={LINKEDIN} className={BUTTON}>LinkedIn</a>
            </div>
          }
        >
          <p className="mb-4 text-lg">{CONTROLLER.name}, mechanical engineering student</p>
          <h1 className="text-3xl text-balance text-parchment sm:text-5xl">
            I take a real problem all the way to a live product. I direct AI on the way and check its work.
          </h1>
        </Rope>
      </header>

      <div className="border-b border-charcoal/10 bg-stone py-7">
        <dl className="mx-auto flex max-w-5xl flex-wrap justify-between gap-x-12 gap-y-5 px-5">
          {FIGURES.map(([figure, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt>{label}</dt>
              <dd className="font-display text-4xl text-charcoal tabular-nums">
                <Count to={figure} />
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div id="stories">
        <Story
          title="An idea I tested and dropped"
          show={
            <>
              <Seating />
              <p className="mt-2 text-sm">Illustration. Each colour is a household.</p>
              <ul className="mt-4 text-sm">
                {SCORES.map(([name, score]) => (
                  <li key={name} className="grid grid-cols-[9.5rem_1fr_3rem] items-center gap-2 py-1">
                    {name}
                    {/* Out of 4046, so every bar starts at zero. */}
                    <span aria-hidden className="h-2.5 rounded-full bg-gold" style={{ width: `${score / 40.46}%` }} />
                    {score}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm">
                Mean score over eight made-up weddings. <a href={`${REPO}/blob/main/docs/SEATING-SOLVER.md`} className="underline">The benchmark</a>
              </p>
            </>
          }
        >
          <Part heading="Problem">Seat a whole wedding, keeping households together and filling tables sensibly.</Part>
          <Part heading="What I did">
            The solver moved one guest at a time, so I suspected it couldn’t move a family of four without splitting them up first. Moving whole
            households scored 6% better on one test wedding. Before I believed that, I built a benchmark of eight weddings.
          </Part>
          <Part heading="Result">
            Across all eight, the best gain was 0.8% for 40% more time, so I left the solver as it was. One test wedding had misled me.
          </Part>
        </Story>

        <Story
          flip
          title="Keeping two phones in step"
          show={
            <>
              <Sync />
              <p className="mt-2 text-sm">
                Illustration with made-up names. <a href={`${REPO}/blob/main/suite/lib/store/sync.property.test.ts`} className="underline">The test</a>
              </p>
            </>
          }
        >
          <Part heading="Problem">Two people often plan at the same time, sometimes offline, and both need to keep their changes.</Part>
          <Part heading="What I did">
            Each wedding is one document with a version number. If someone saves over an old version, the save is refused and the changes are merged
            part by part. A test runs two copies of the app’s data store through hundreds of random orders of events.
          </Part>
          <Part heading="Result">
            The test found a bug: a “Not synced” warning stayed up after the account was reachable again. I fixed it.
          </Part>
        </Story>

        <Story title="Agentic coding, with guardrails" show={<Gates />}>
          <p>
            I leveraged agentic coding techniques and put guardrails around them: evidence before a fix, a failing test with each bug fix, and four
            checks that must pass before anything merges. Each Monday the live site is updated with what passed.
          </p>
        </Story>
      </div>

      <section className="py-16">
        <div className="mx-auto max-w-5xl px-5">
          <h2 className="mb-5 text-3xl">See it working</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <Clip name="seat-to-card" caption="Seat a guest and the place card follows." />
            <Clip name="ceremony-moves" caption="Move the ceremony and the day moves with it." />
          </div>
        </div>
      </section>

      <section className="bg-charcoal py-14 text-stone">
        <div className="mx-auto max-w-5xl px-5">
          <h2 className="text-3xl text-parchment">The code is open</h2>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={REPO} className={BUTTON}>Read the code</a>
            <a href={LINKEDIN} className={BUTTON}>LinkedIn</a>
          </div>
          <p className="mt-7">Built with Next.js, React, TypeScript, Supabase and Postgres, zod, Playwright, GitHub Actions, Sentry and Vercel.</p>
        </div>
      </section>
    </main>
  );
}
