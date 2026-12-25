import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CONTROLLER } from "@/lib/legal";
import { KO_FI_URL } from "@/lib/support";

export const metadata: Metadata = {
  title: { absolute: "Who's behind Knotwork" },
  description: "Who makes Knotwork, why it is free, what happens to your wedding and how to take it with you.",
  alternates: { canonical: "/about" },
};

const LINK = "underline underline-offset-2 hover:text-charcoal";

/** Outside the app's route group, like support: a couple deciding whether to trust it may have no wedding yet. */
export default function About() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
      <h1 className="text-3xl">Who&rsquo;s behind Knotwork</h1>

      <p className="mt-6 text-slate">
        I&rsquo;m {CONTROLLER.name}, a mechanical engineering student, happily married to my gorgeous wife Charis. I started
        Knotwork because doing a seating plan in Excel was painful and I couldn&rsquo;t visualise it. I look after it myself.
      </p>

      <figure className="mt-8">
        <Image
          src="/about/wedding.webp"
          width={1000}
          height={1500}
          sizes="(min-width: 640px) 384px, 100vw"
          alt="A bride in a white gown and a groom in a blue suit walking down a church aisle, smiling, as guests take photos."
          className="mx-auto w-full max-w-sm rounded-lg border border-charcoal/10 shadow-lg"
        />
        <figcaption className="mt-3 text-center text-sm text-slate">Our wedding. We planned it with Knotwork. Photo: Sam and Esther Photography.</figcaption>
      </figure>

      <section className="mt-8">
        <h2 className="text-xl">Why we married</h2>
        <p className="mt-3 text-slate">
          We&rsquo;re Christians, and we see marriage as a covenant: a promise made before God to love each other and stay, in
          good times and hard ones. We wanted to make that promise in front of the people we love.
        </p>
        <p className="mt-3 text-slate">
          &ldquo;A threefold cord is not quickly broken&rdquo; (Ecclesiastes 4:12). For us the three are husband, wife and God.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl">Why it&rsquo;s free</h2>
        <p className="mt-3 text-slate">
          Knotwork has no paid tier or adverts, and nobody pays to be recommended to you. If it saves you an evening, you can{" "}
          <a href={KO_FI_URL} className={LINK}>leave a tip</a>. It changes nothing about what you can use.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl">Your wedding and your data</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate">
          <li>Without an account, your wedding stays in your browser.</li>
          <li>
            With an account, it&rsquo;s also kept on a server, encrypted at rest. It isn&rsquo;t end-to-end encrypted, so as the
            person running it I could read the database. The <Link href="/privacy" className={LINK}>privacy policy</Link> has the
            detail.
          </li>
          <li>
            <strong>Export backup</strong>, under <Link href="/settings?tab=account" className={LINK}>Settings then Account</Link>,
            saves your whole wedding as one file. Keep a copy somewhere safe.
          </li>
          <li>
            The <a href="https://github.com/JFrusher/Knotwork" className={LINK}>code is public</a>, so you can check all this or
            run your own copy.
          </li>
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl">Updates and help</h2>
        <p className="mt-3 text-slate">
          <a href="https://github.com/JFrusher/Knotwork/blob/main/CHANGELOG.md" className={LINK}>What&rsquo;s new</a> lists what
          has changed. If something is broken or missing, email me at{" "}
          <a href={`mailto:${CONTROLLER.email}`} className={LINK}>{CONTROLLER.email}</a> or use <em>Give feedback</em> at the foot
          of any page.
        </p>
      </section>

      <p className="mt-12 border-t border-stone pt-6 text-sm">
        <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-charcoal">
          Back to Knotwork
        </Link>
      </p>
    </main>
  );
}
