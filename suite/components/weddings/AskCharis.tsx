"use client";

import { useState } from "react";
import { Button, SelectField, TextArea } from "@/components/ui/controls";
import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { handToCharis } from "@/lib/assistant/handover";
import { useAllow } from "@/lib/assistant/useAllow";
import { currentOwnKey } from "@/lib/assistant/useOwnKey";
import { askAbout } from "@/lib/planner/ask";
import type { Client } from "@/lib/planner/clients";
import type { Due } from "@/lib/planner/fortnight";

/** Charis across every couple: a question about the whole list, or a supplier's email taken to the wedding it is about. */
export function AskCharis({ weddings, clients, due, today }: { weddings: WeddingListingWithState[]; clients: Client[]; due: Due[]; today: string }) {
  const { level, reads } = useAllow();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [about, setAbout] = useState("");
  // At Off, as this person chose in Settings, there is no Charis at all.
  if (level === "off") return null;

  async function ask() {
    setBusy(true);
    setAnswer("");
    setProblem("");
    try {
      const { sent, reveal } = askAbout(weddings, clients, due, today, question, reads);
      const response = await fetch("/api/planner/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...sent, ownKey: currentOwnKey() ?? undefined }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        return setProblem(body.error ?? "Charis could not answer just now.");
      }
      const words = await response.text();
      if (!words.trim()) return setProblem("Charis had nothing to say to that. Try asking another way.");
      setAnswer(reveal(words));
    } catch {
      setProblem("Charis could not be reached. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const theirs = weddings.filter((w) => w.role !== "partner");
  return (
    <section aria-label="Ask Charis" className="rounded-lg border border-charcoal/10 px-4 text-sm text-charcoal">
      <details>
      <summary className="min-h-11 cursor-pointer py-3">
        <h2 className="inline font-display text-xl">Ask Charis about all your weddings</h2>
      </summary>
      <div className="space-y-2 pb-4">
        <TextArea label="Your question, such as: what is late this week?" value={question} onChange={setQuestion} rows={2} />
        <Button disabled={busy || !question.trim()} onClick={() => void ask()}>
          {busy ? "Asking…" : "Ask"}
        </Button>
        <p role="status" className="whitespace-pre-line">{answer}</p>
        {problem ? <p role="alert" className="text-danger">{problem}</p> : null}
        {theirs.length > 0 ? (
           <details>
            <summary className="cursor-pointer text-slate">Got an email from a supplier?</summary>
            <div className="mt-2 space-y-2">
              <SelectField
                label="Which wedding is it about?"
                value={about}
                onChange={setAbout}
                options={[{ value: "", label: "Choose one" }, ...theirs.map((w) => ({ value: w.weddingId, label: w.names || "A wedding with no names yet" }))]}
              />
              <TextArea label="The email" value={email} onChange={setEmail} rows={4} />
              <Button
                disabled={!about || !email.trim()}
                onClick={() => {
                  handToCharis(about, email);
                  // A full load, never a client-side one — see `/open`.
                  window.location.assign(`/open/${about}?next=${encodeURIComponent("/timeline")}`);
                }}
              >
                Open their wedding with this
              </Button>
            </div>
           </details>
        ) : null}
      </div>
      </details>
    </section>
  );
}
