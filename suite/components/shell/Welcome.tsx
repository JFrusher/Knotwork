"use client";

import { useSay } from "@/lib/words/useWords";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, Compass, HandHeart, HardDrive, Settings2, UserRound, Users } from "lucide-react";
import { browserClient } from "@/lib/accounts/browserClient";
import { TOOLS } from "@/lib/tools";
import { useTour } from "@/lib/tour/useTour";
import { hasSeatingPlan, keepSeating, SAMPLE_GUESTS } from "@/lib/calculators/seatingDemo";
import { isWeddingEmpty, loadExampleWedding } from "@/lib/tour/exampleWedding";
import { EXAMPLE_MARK } from "@/lib/documents/mergeCloudDocument";
import { useConfirm } from "@/components/ui/Confirm";
import { PRIMARY_ACTION, QUIET_ACTION } from "@/components/ui/actions";
import { Snowfall } from "./Snowfall";
import { SignInFailed } from "./SignInFailed";
import { Testimonials } from "./Testimonials";
import { TESTIMONIALS } from "@/lib/testimonials";
import { CONTROLLER } from "@/lib/legal";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { reportError } from "@/lib/sentry/report";

/**
 * The front page for someone with nothing in their wedding yet.
 *
 * The dashboard answers "where do things stand?", which on an empty wedding is
 * six cards saying "nothing yet" — the worst possible first impression, and
 * no answer to the question a new visitor actually has: what is this, and how
 * do I try it? So until there is anything in the wedding, this answers that
 * instead: what Knotwork looks like, and the ways in — look around a finished
 * wedding first, start your own, or bring what you already have.
 *
 * Gone the moment anything is in the wedding, by whichever way in.
 */
export function Welcome() {
  const say = useSay();
  const [notPlanner, sayNotPlanner] = useNotPlanner();
  return (
    <div className="relative mx-auto max-w-5xl px-4 py-10 sm:py-16">
      <Snowfall />
      <SignInFailed />

      {notPlanner ? null : (
        <div className="relative mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold bg-gold/10 px-4 py-3 text-charcoal">
          <p>Plan weddings for other people?</p>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/planners" className={PRIMARY_ACTION}>
              I&rsquo;m a wedding planner
            </Link>
            <button type="button" className={QUIET_ACTION} onClick={() => sayNotPlanner(true)}>
              I&rsquo;m not
            </button>
          </div>
        </div>
      )}

      <section aria-labelledby="welcome-heading" className="grid items-center gap-10 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <h1 id="welcome-heading" className="font-display text-4xl leading-[1.1] text-charcoal sm:text-6xl">
            A seating plan you can see, not an Excel sheet.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate sm:text-xl">
            In a spreadsheet you cannot picture the room. Put your guests on tables you can move, and
            every place card already knows its table. Free for US and UK weddings, no account needed.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <TrySeating />
            <ExploreTheExample />
            <Link href="/setup" className={QUIET_ACTION}>
              <Settings2 size={17} aria-hidden /> Set up your wedding
            </Link>
          </div>
          <p className="mt-5 text-sm text-slate">
            Have a list already?{" "}
            <Link href="/guests" className={TEXT_LINK}>
              Import a guest list
            </Link>{" "}
            from Joy, Zola, The Knot or a spreadsheet, or{" "}
            <Link href="/settings?tab=account" className={TEXT_LINK}>
              open a saved file
            </Link>
            .
          </p>
          <ReturningVisitor />
          {notPlanner ? (
            <p className="mt-2 text-sm text-slate">
              Planning for other people after all?{" "}
              <Link href="/planners" className={TEXT_LINK} onClick={() => sayNotPlanner(false)}>
                I&rsquo;m a wedding planner
              </Link>
            </p>
          ) : null}
        </div>
        <Preview />
      </section>

      <ul aria-label="Promises" className="mt-10 grid gap-4 border-y border-charcoal/10 py-6 text-sm text-slate sm:grid-cols-3">
        <Pledge icon={HardDrive}>Your wedding stays in this browser unless you choose to sync it.</Pledge>
        <Pledge icon={UserRound}>No account needed. Open it and start.</Pledge>
        <Pledge icon={HandHeart}>Free for good: no ads, no paid tier, no upsell.</Pledge>
      </ul>

      <p className="mt-4 text-sm text-slate">
        Made by {CONTROLLER.name}.{" "}
        <Link href="/about" className={TEXT_LINK}>
          Why it is free, and what happens to your wedding
        </Link>
      </p>

      <section aria-labelledby="inside-heading" className="mt-14">
        <h2 id="inside-heading" className="font-display text-2xl text-charcoal sm:text-3xl">
          Everything in one wedding
        </h2>
        <p className="mt-2 text-slate">
          Five tools are on from the start. Add the rest from the toolbox when you want them.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <ToolTile icon={Users} name="Guests" tagline="The one list every other tool builds on." />
          {TOOLS.filter((tool) => !tool.preview).map((tool) => (
            <ToolTile key={tool.id} icon={tool.icon} name={tool.name} tagline={say(tool.tagline)} />
          ))}
        </ul>
      </section>

      <Testimonials quotes={TESTIMONIALS} />
    </div>
  );
}

const NOT_PLANNER = "knotwork.planner.no";

/** Said once, the planner question stays away on this device. Read after the page is up: the server cannot know. */
function useNotPlanner() {
  const [no, setNo] = useState(false);
  useEffect(() => {
    try {
      setNo(localStorage.getItem(NOT_PLANNER) !== null);
    } catch {
      // Blocked storage keeps no answer, so the question is asked.
    }
  }, []);
  function say(not: boolean) {
    setNo(not);
    try {
      if (not) localStorage.setItem(NOT_PLANNER, "1");
      else localStorage.removeItem(NOT_PLANNER);
    } catch {
      // Blocked storage: the answer holds until the page is reloaded.
    }
  }
  return [no, say] as const;
}

const TEXT_LINK = "text-charcoal underline decoration-gold underline-offset-4 hover:decoration-charcoal";

/** The example wedding as it looks: a stranger decides from the picture, not the words. */
function Preview() {
  return (
    <figure className="relative pb-10 lg:pb-0">
      <Image
        src="/welcome/seating.webp"
        width={1200}
        height={900}
        priority
        sizes="(min-width: 1024px) 560px, 100vw"
        alt="The seating plan of the example wedding: a top table and thirteen round tables, each guest in their seat."
        className="rounded-lg border border-charcoal/10 shadow-lg"
      />
      <Image
        src="/welcome/place-cards.webp"
        width={480}
        height={676}
        sizes="160px"
        alt="A sheet of place cards printed from that plan, each with its guest's name and table."
        className="absolute -bottom-2 -left-3 w-32 rounded border border-charcoal/10 shadow-xl sm:w-40 lg:-bottom-8 lg:-left-8"
      />
      <figcaption className="mt-3 pl-36 text-right text-xs text-slate sm:pl-44 lg:mt-10">
        The example wedding. Seat someone, and their place card knows the table.
      </figcaption>
    </figure>
  );
}

/** Sample guests on tables, so the first minute shows a seating plan rather than an empty room. */
function TrySeating() {
  const router = useRouter();
  const ready = useKnotworkStore((s) => s.status === "ready");
  function seat() {
    const { doc, raw, setSlices } = useKnotworkStore.getState();
    // Something already seated is theirs: open it rather than add sample guests to it.
    if (!hasSeatingPlan(doc)) {
      // Marked as an example where the wedding was empty, so the banner offers the way back out.
      const sample = isWeddingEmpty();
      setSlices(keepSeating(doc, raw, SAMPLE_GUESTS, 8), { label: "sample guests" });
      const { raw: seated, replaceDocument } = useKnotworkStore.getState();
      if (sample) replaceDocument({ ...seated, [EXAMPLE_MARK]: true }, { silent: true });
    }
    router.push("/seating");
  }
  return (
    <button type="button" onClick={seat} disabled={!ready} className={PRIMARY_ACTION}>
      <Armchair size={17} aria-hidden /> Try the seating plan
    </button>
  );
}

function ExploreTheExample() {
  // Only the overview's few steps: "1 of 29" put people off before the first. "Take a tour" still walks every tool.
  const { start } = useTour();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The welcome shows while a stored wedding may still be loading: until it has, "empty" is not known.
  const ready = useKnotworkStore((s) => s.status !== "idle" && s.status !== "loading");

  async function explore() {
    setBusy(true);
    setError(null);
    try {
      if ((await loadExampleWedding(confirm)) === "loaded") start("shell");
    } catch (cause) {
      reportError(cause, "loading the example wedding");
      setError(cause instanceof Error ? cause.message : "The example wedding could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      <button type="button" onClick={() => void explore()} disabled={busy || !ready} className={QUIET_ACTION}>
        <Compass size={17} aria-hidden /> {busy ? "Opening the example..." : "Explore the example wedding"}
      </button>
      {error && (
        <p role="alert" className="mt-3 rounded border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-charcoal">
          {error}
        </p>
      )}
    </div>
  );
}

/** Only where accounts exist: a link to a page saying "not set up here" helps nobody. */
function ReturningVisitor() {
  if (!browserClient()) return null;
  return (
    <p className="mt-2 text-sm text-slate">
      Already planning on another device?{" "}
      <Link href="/login" className={TEXT_LINK}>
        Sign in to carry on
      </Link>
    </p>
  );
}

function Pledge({ icon: Icon, children }: { icon: typeof Compass; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon size={17} className="mt-0.5 shrink-0 text-gold" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

function ToolTile({ icon: Icon, name, tagline }: { icon: typeof Compass; name: string; tagline: string }) {
  return (
    <li className="flex items-start gap-3 rounded-lg border border-charcoal/10 bg-parchment p-4">
      <Icon size={18} className="mt-0.5 shrink-0 text-slate" aria-hidden />
      <div>
        <p className="font-medium text-charcoal">{name}</p>
        <p className="mt-0.5 text-sm text-slate">{tagline}</p>
      </div>
    </li>
  );
}
