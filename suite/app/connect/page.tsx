import type { Metadata } from "next";
import Link from "next/link";
import { siteUrl } from "@/lib/env";

export const metadata: Metadata = {
  title: "Use Knotwork from Claude or ChatGPT",
  description:
    "Connect your Knotwork wedding to Claude or ChatGPT: read it, plan changes and make them, never send. Or add the free wedding calculators to any AI, no account needed.",
  alternates: { canonical: "/connect" },
};

/**
 * How to reach Knotwork from someone's own AI: the wedding connector, which
 * signs in, and the calculators, which do not. Public, like /charis.
 */
export default function ConnectPage() {
  const base = siteUrl();
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
      <h1 className="text-3xl">Use Knotwork from your own AI</h1>
      <p className="mt-4 text-slate">
        Plan your wedding from Claude or ChatGPT, with the same guest list, seating and day you have in Knotwork. Your AI can read the
        wedding, show you a change step by step and make it when you say so. It can write a message, but it cannot send one: that waits
        in your To send tray until you press Send.
      </p>

      <Section title="Your wedding, in Claude">
        <p>You need a Knotwork account with your wedding saved to it.</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>In Claude, open Settings, then Connectors, and add a custom connector.</li>
          <li>Call it Knotwork and paste this address:</li>
        </ol>
        <Address url={`${base}/api/mcp`} />
        <ol start={3} className="list-decimal space-y-2 pl-5">
          <li>Press Connect and sign in to Knotwork. Choose Allow.</li>
          <li>Ask Claude about your wedding: &ldquo;Who is still without a table?&rdquo;</li>
        </ol>
      </Section>

      <Section title="Your wedding, in ChatGPT">
        <p>
          ChatGPT takes the same address. Where your plan allows custom connectors, add one in ChatGPT&rsquo;s settings with the address
          above, then sign in to Knotwork when it asks.
        </p>
      </Section>

      <Section title="What your AI never gets">
        <p>
          Email addresses and phone numbers are never sent to it, and it cannot send anything. Only weddings you are on are open to it, and
          you can disconnect it from your AI&rsquo;s settings at any time.
        </p>
      </Section>

      <Section title="The calculators, in any AI">
        <p>
          The tables, drinks, budget, timeline and family photo calculators work in any AI that takes an MCP server, with no account and
          no sign-in. Add this address the same way:
        </p>
        <Address url={`${base}/api/mcp/calculators`} />
      </Section>

      <Section title="Or paste it in">
        <p>
          Any AI at all: in Knotwork, open{" "}
          <Link href="/settings?tab=charis" className="underline underline-offset-2 hover:text-charcoal">
            Settings, Charis
          </Link>
          , and copy your wedding as text. It has names, replies, tables, the day and your tasks, and leaves out contact details, dietary
          needs and notes.
        </p>
      </Section>
    </main>
  );
}

function Address({ url }: { url: string }) {
  return <p className="rounded border border-charcoal/15 bg-white px-3 py-2 font-mono text-sm break-all text-charcoal">{url}</p>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl">{title}</h2>
      <div className="mt-3 space-y-3 text-slate">{children}</div>
    </section>
  );
}
