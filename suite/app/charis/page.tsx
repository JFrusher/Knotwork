import type { Metadata } from "next";
import Link from "next/link";
import { CharisMark } from "@/components/charis/CharisMark";

export const metadata: Metadata = {
  title: "Charis, the wedding assistant",
  description:
    "How Knotwork's assistant answers about a whole wedding, offers to do the work, and never sees a guest's name.",
  alternates: { canonical: "/charis" },
};

/**
 * What Charis is and how she is built, for anyone: couples deciding whether to
 * trust her, and people curious how. Outside the app, like /support.
 */
export default function CharisPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
      <div className="flex items-center gap-4">
        <span className="grid size-16 place-items-center rounded-[20px] bg-charcoal shadow-[0_0_0_1px_rgb(212_175_55/0.35)]">
          <CharisMark tile state="thinking" size={64} />
        </span>
        <div>
          <h1 className="text-3xl">Charis</h1>
          <p className="text-slate">Your whole wedding, in one conversation.</p>
        </div>
      </div>

      <p className="mt-8 text-slate">
        Ask Charis anything about your wedding, by typing or by holding to talk. She knows the guest list, the
        seating plan, the running order, the jobs on the day and what is still to do. And when there is work in
        the answer, she offers to do it: you see exactly what she would change, and why, before you say yes.
      </p>

      <p className="mt-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 text-sm text-charcoal transition hover:bg-gold/25"
        >
          Try her on the example wedding
        </Link>
        <span className="ml-3 text-sm text-slate">No account needed. Tap the gold mark, bottom right.</span>
      </p>

      <Section title="She offers, you decide">
        <p>
          Ask who is still without a table and Charis tells you, then offers to seat them. The card shows each
          guest, the table she chose and the reason: with their plus-one, with their family, away from someone
          they should be kept apart from. The tables light up in gold on your floor plan while you look. Say
          yes, and the guests drop into their seats one by one. One Undo puts it all back.
        </p>
        <p>
          Not quite right? Say so: &ldquo;put Niamh with the uni friends instead&rdquo;, and the plan is worked
          out again with your choice in it.
        </p>
        <p>
          She does the same for seating clashes, jobs on the day with nobody on them, the dietary list for your
          caterer, and the guests yet to reply. For those she writes a warm note and fills in each guest&rsquo;s
          name, ready to send from your own email.
        </p>
        <p>
          You don&rsquo;t have to ask first. When something needs doing, a small gold number appears on her
          mark, and opening her shows what she noticed.
        </p>
      </Section>

      <Section title="She never sees a name">
        <p>Your guest list stays on your device. Before anything goes to the AI model, Knotwork:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Replaces every guest and helper with a code, G1, G2, P1, and swaps any name you type in your question
            for its code as well.
          </li>
          <li>
            Sends only what an answer needs: RSVP, side, table, group, and a dietary <em>category</em>, never the
            words a guest wrote, which can be medical. No emails, no phone numbers, no addresses, no notes.
          </li>
          <li>
            Checks again on the server, and refuses to send anything that looks like an email, link, phone
            number or postcode.
          </li>
        </ol>
        <p>
          The answer comes back in codes, and your browser puts the names back in. Under every answer,
          &ldquo;What Charis saw&rdquo; shows exactly what left your device for it. Knotwork keeps none of it.
        </p>
      </Section>

      <Section title="The model chooses; the app does the work">
        <p>
          A language model is good at understanding a question and bad at being right about forty tables. So
          Charis&rsquo;s model never edits your wedding. It can only choose from a list of things the app
          already knows how to do. The plan itself, who goes where and why, is worked out by ordinary code in
          your browser. The same wedding always gives the same plan, every rule is checked by a test, and
          nothing the model writes can reach your data.
        </p>
      </Section>

      <Section title="Under the hood">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            An open-weight model on Groq, streamed word by word. Signed-in couples get 50 questions a day, and
            visitors a few, on the free tier.
          </li>
          <li>
            Planners for seating, clashes, crew and lists, each a pure function of the wedding with its own
            tests, including one that a whole wedding of personal details leaks nothing.
          </li>
          <li>
            Voice through the browser&rsquo;s own speech recognition, with a listening light that follows your
            voice. The loading mark is Knotwork&rsquo;s own: the seats waltz round the table.
          </li>
          <li>
            Every change Charis makes is a single entry in the wedding&rsquo;s history, labelled as hers, so
            Undo always means what it says.
          </li>
        </ul>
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
