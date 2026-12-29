"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import type { WeddingListingWithState } from "@/lib/accounts/handlers";
import { Button } from "@/components/ui/controls";
import { daysToGo, WeddingList } from "@/components/weddings/WeddingList";
import { BrandPanel } from "@/components/brand/BrandPanel";
import { Enquiries } from "@/components/weddings/Enquiries";
import { AskCharis } from "@/components/weddings/AskCharis";
import { PlannerPagePanel } from "@/components/weddings/PlannerPagePanel";
import { MessagesPanel } from "@/components/weddings/MessagesPanel";
import { Reach } from "@/components/weddings/Reach";
import { NEARNESS, nearness, sameDay, type Message } from "@/lib/planner/couples";
import { TextField } from "@/components/ui/controls";
import { MoneyYear } from "@/components/weddings/MoneyYear";
import { PaymentPanel } from "@/components/weddings/PaymentPanel";
import { RecipePanel } from "@/components/weddings/RecipePanel";
import { SinceLast } from "@/components/weddings/SinceLast";
import { SuppliersPanel } from "@/components/weddings/SuppliersPanel";
import { CalendarLink } from "@/components/weddings/CalendarLink";
import { ClientPanel, STAGES } from "@/components/weddings/ClientPanel";
import { newClient, type Client } from "@/lib/planner/clients";
import { coupleMailto } from "@/lib/planner/coupleMailto";
import { clearHandover, handOver } from "@/lib/accounts/enquiryHandover";
import { membersOf } from "@/lib/accounts/membersOf";
import { fortnight } from "@/lib/planner/fortnight";
import { longDate, todayIso } from "@/lib/dates";
import { useWords } from "@/lib/words/useWords";
import { useConfirm } from "@/components/ui/Confirm";
import { forgetAside } from "@/lib/store/openWedding";

/** The server's own words for what went wrong, or `fallback`. */
async function send(url: string, method: string, body: unknown, fallback: string): Promise<unknown> {
  const response = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const reply = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(reply?.error ?? fallback);
  return reply;
}

async function loadClients(): Promise<Client[]> {
  const response = await fetch("/api/planner/clients");
  const reply = (await response.json().catch(() => null)) as { clients?: Client[]; error?: string } | null;
  if (!response.ok || !reply?.clients) throw new Error(reply?.error ?? "Your clients could not be loaded.");
  return reply.clients;
}

/**
 * Every wedding the account is on — for a planner, one per client.
 *
 * Also the planners' door: signing in with this as the destination starts no
 * wedding of their own (see `/auth/callback`'s `startsAWedding`).
 */
export default function WeddingsPage() {
  const open = useKnotworkStore((s) => s.weddingId);
  const [weddings, setWeddings] = useState<WeddingListingWithState[] | "signed-out" | null>(null);
  /** Null until loaded: a record made before then would clash with the one already kept. */
  const [kept, setClients] = useState<Client[] | null>(null);
  const clients = kept ?? [];
  /** The record in the panel, and what to call it. */
  const [shown, setShown] = useState<{ client: Client; title: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [branding, setBranding] = useState(false);
  const [paying, setPaying] = useState(false);
  const [rolodex, setRolodex] = useState(false);
  const [building, setBuilding] = useState(false);
  const [recipe, setRecipe] = useState(false);
  const [wording, setWording] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [find, setFind] = useState("");
  const [me, setMe] = useState<string | null>(null);
  const confirm = useConfirm();
  /** The wedding already made for a record, so a retry does not make another. */
  const made = useRef(new Map<string, string>());
  const words = useWords();

  useEffect(() => {
    void (async () => {
      // Our own date, for what has fallen due.
      const response = await fetch(`/api/accounts/weddings?today=${todayIso()}`);
      if (response.status === 401) return setWeddings("signed-out");
      const body = (await response.json().catch(() => null)) as { weddings?: WeddingListingWithState[]; me?: string; error?: string } | null;
      if (!response.ok || !body?.weddings) return setProblem(body?.error ?? "Your weddings could not be loaded.");
      setMe(body.me ?? null);
      // The weddings first: a failure with the records must not hide them.
      setWeddings(body.weddings);
      setClients(await loadClients());
      const wording = await fetch("/api/planner/messages");
      const read = (await wording.json().catch(() => null)) as { account?: string; messages?: Message[]; error?: string } | null;
      if (!wording.ok || !read?.messages) return setProblem(read?.error ?? "Your messages could not be loaded.");
      if (read.account !== body.me) return setProblem("You have signed in to another account. Reload the page.");
      setMessages(read.messages);
    })().catch((cause: unknown) => setProblem(cause instanceof Error ? cause.message : "Your weddings could not be loaded."));
  }, []);

  /** Run something that writes, showing what went wrong if it does. */
  async function attempt(work: () => Promise<void>) {
    try {
      await work();
      setProblem(null);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function newWedding(): Promise<string> {
    const reply = (await send("/api/accounts/weddings", "POST", { role: "planner" }, "The wedding could not be started.")) as { weddingId: string };
    return reply.weddingId;
  }

  async function save(client: Client) {
    const reply = (await send("/api/planner/clients", "PUT", { ...client, account: me }, "That could not be saved.")) as { client: Client };
    const saved = reply.client;
    setClients((list) => list && (list.some((c) => c.id === saved.id) ? list.map((c) => (c.id === saved.id ? saved : c)) : [...list, saved]));
    // The open panel's next write must follow on from this one.
    setShown((was) => was && (was.client.id === saved.id ? { ...was, client: { ...was.client, version: saved.version } } : was));
    return saved;
  }

  async function removeClient(client: Client) {
    const yes = await confirm({
      title: "Delete your record of them?",
      body: "Your notes, fee, to-dos, files, quotes and invoices for them go. Their wedding, if there is one, stays.",
      action: "Delete",
      tone: "danger",
    });
    if (!yes) return;
    await send("/api/planner/clients", "DELETE", { id: client.id, version: client.version, account: me }, "That could not be deleted.");
    setClients((list) => list && list.filter((c) => c.id !== client.id));
    setShown(null);
  }

  /** Go through the welcome, which asks the couple's names and date. */
  const welcome = (weddingId: string) => window.location.assign(`/open/${weddingId}?next=${encodeURIComponent("/welcome?new=1&client=1")}`);

  async function startClientWedding() {
    setStarting(true);
    clearHandover();
    await attempt(async () => welcome(await newWedding()));
    setStarting(false);
  }

  /** The record is saved first, so a refusal makes no wedding and loses nothing. */
  async function startFromEnquiry(client: Client) {
    const kept = await save(client);
    const weddingId = made.current.get(client.id) ?? (await newWedding());
    made.current.set(client.id, weddingId);
    await save({ ...kept, weddingId, content: { ...kept.content, stage: "booked" } });
    // Shut the panel first: still open, it would warn about leaving work that is saved.
    flushSync(() => setShown(null));
    handOver(client.content.name, client.content.date);
    welcome(weddingId);
  }

  async function leave(wedding: WeddingListingWithState) {
    const yes = await confirm({
      title: `Leave ${wedding.names || "this wedding"}?`,
      body: "You lose access to it. Anyone else on it keeps it; if you are the last one on it, it is deleted.",
      action: "Leave",
      tone: "danger",
    });
    if (!yes || !me) return;
    await attempt(async () => {
      await send("/api/accounts/members", "DELETE", { weddingId: wedding.weddingId, userId: me }, "That could not be done.");
      await forgetAside(wedding.weddingId);
      setWeddings((list) => (Array.isArray(list) ? list.filter((w) => w.weddingId !== wedding.weddingId) : list));
      // Leaving may have deleted the wedding, which empties the link on its record.
      setClients(await loadClients());
    });
  }

  async function emailCouple(wedding: WeddingListingWithState) {
    await attempt(async () => {
      const href = coupleMailto(await membersOf(wedding.weddingId), wedding.names);
      if (!href) throw new Error(`Neither of the couple has joined ${wedding.names || "that wedding"} yet. Invite them from their wedding's home page.`);
      window.location.assign(href);
    });
  }

  function details(wedding: WeddingListingWithState) {
    const kept = clients.find((c) => c.weddingId === wedding.weddingId);
    // The wedding's names and date are copied, so the record still has them once the wedding is off the list.
    const from = kept ?? newClient(wedding.weddingId, wedding.names);
    const client = { ...from, content: { ...from.content, name: wedding.names || from.content.name, date: wedding.date || from.content.date } };
    setShown({ client, title: wedding.names || "This client" });
  }

  const listed = Array.isArray(weddings) ? weddings : [];

  /** A listed couple's record takes the date on their wedding, however it is opened. */
  function openRecord(client: Client, title: string) {
    const wedding = listed.find((w) => w.weddingId === client.weddingId);
    if (wedding) return details(wedding);
    setShown({ client, title });
  }
  const today = todayIso();
  const tidied = clients.filter((c) => c.content.archived);
  const current = listed.filter((w) => !tidied.some((c) => c.weddingId === w.weddingId));
  const done = current.filter((w) => w.date !== "" && w.date < today);
  const coming = current.filter((w) => !done.includes(w));
  // Records with no wedding on the list: enquiries, and clients whose wedding is gone.
  const loose = clients.filter((c) => !c.content.archived && !listed.some((w) => w.weddingId === c.weddingId));

  const found = (name: string) => name.toLowerCase().includes(find.trim().toLowerCase());
  const contacts = new Map(clients.flatMap((c) => (c.weddingId ? [[c.weddingId, c.content.contact] as const] : [])));
  // Each wedding once: the ones on the list, then the records that have no wedding there.
  const clashes = sameDay(
    [
      ...current.filter((w) => w.role !== "partner").map((w) => ({ name: w.names, date: w.date })),
      ...loose.filter((c) => c.content.stage !== "lost").map((c) => ({ name: c.content.name, date: c.content.date })),
    ],
    today,
  );

  const records = (heading: string, rows: Client[]) =>
    rows.length === 0 ? null : (
      <section aria-label={heading}>
        <h2 className="font-display text-xl text-charcoal">{heading}</h2>
        <ul className="mt-2 divide-y divide-charcoal/10 rounded-lg border border-charcoal/10">
          {rows.filter((client) => found(client.content.name)).map((client) => (
            <li key={client.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-charcoal">
                  {nearness(client.content.date, today) ? <span aria-hidden className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${NEARNESS[nearness(client.content.date, today)!]}`} /> : null}
                  {client.content.name || "A wedding with no names yet"}
                </p>
                <p className="text-sm text-slate">
                  {[
                    STAGES.find((s) => s.value === client.content.stage)!.label,
                    client.content.date ? longDate(client.content.date, words) : "No date yet",
                    client.content.date >= today ? daysToGo(client.content.date) : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Reach contact={client.content.contact} name={client.content.name || "this couple"} />
              <Button onClick={() => setShown({ client, title: client.content.name })}>Client record</Button>
            </li>
          ))}
        </ul>
      </section>
    );

  const due = fortnight(current, clients, today, words);

  const list = (heading: string, rows: WeddingListingWithState[]) =>
    rows.length === 0 ? null : (
      <section aria-label={heading}>
        <h2 className="mb-2 font-display text-xl text-charcoal">{heading}</h2>
        <WeddingList weddings={rows.filter((w) => found(w.names))} contacts={contacts} open={open} onLeave={(w) => void leave(w)} onDetails={kept ? details : undefined} onEmail={(w) => void emailCouple(w)} />
      </section>
    );

  return (
    <div className="mx-auto max-w-2xl px-6 py-12 sm:py-16">
      <h1 className="font-display text-3xl text-charcoal">Your weddings</h1>

      {problem ? (
        <p role="alert" className="mt-6 rounded border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-charcoal">
          {problem}
        </p>
      ) : null}

      {weddings === "signed-out" ? (
        <div className="mt-6 space-y-4">
          <p className="text-slate">Planning weddings for clients? Sign in to see them all in one place.</p>
          <Link
            href={`/login?next=${encodeURIComponent("/weddings")}`}
            className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm text-charcoal transition hover:bg-gold/25"
          >
            Sign in
          </Link>
        </div>
      ) : weddings === null ? (
        problem ? null : <p className="mt-6 text-slate">Loading…</p>
      ) : (
        <div className="mt-6 space-y-6">
          <nav aria-label="Your business" className="flex flex-wrap items-start gap-4">
            <details>
              <summary className="min-h-11 cursor-pointer rounded border border-charcoal/15 bg-parchment px-3 py-2.5 text-sm text-charcoal">Your settings</summary>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => setBranding(true)}>Your name and logo</Button>
                <Button onClick={() => setPaying(true)}>Your payment details</Button>
                <Button onClick={() => setWording(true)}>Your messages</Button>
                <Button onClick={() => setRolodex(true)}>Your suppliers</Button>
                <Button onClick={() => setBuilding(true)}>Your page</Button>
                <Button onClick={() => setRecipe(true)}>Your usual jobs</Button>
              </div>
            </details>
            <Link href="/library" className="flex min-h-11 items-center text-sm text-charcoal underline">
              Your library
            </Link>
          </nav>
          {weddings.length === 0 && clients.length === 0 ? (
            <p className="text-slate">None yet. Note an enquiry, or start a wedding for a client and invite the couple to it.</p>
          ) : null}
          {kept ? (
            <Enquiries
              taken={(date) => [
                ...current.filter((w) => w.date === date).map((w) => w.names || "a wedding"),
                ...clients.filter((c) => !c.weddingId && c.content.stage === "booked" && c.content.date === date).map((c) => c.content.name),
              ]}
              onAdd={save}
            />
          ) : null}
          {me && current.some((w) => w.role === "planner") ? <SinceLast account={me} weddings={current.filter((w) => w.role === "planner")} /> : null}
          {due.length === 0 ? null : (
            <section aria-label="Needs you now" className="rounded-lg border border-gold bg-gold/10 p-4">
              <h2 className="font-display text-xl text-charcoal">Needs you now</h2>
              <ul className="mt-2 divide-y divide-charcoal/10">
                {due.map((item) => (
                  <li key={item.key} className="flex flex-wrap items-center justify-between gap-3 py-2">
                    <p className="min-w-0 flex-1 text-sm text-charcoal">
                      <span className="block text-slate">{item.who}</span>
                      {item.text}
                    </p>
                    {"client" in item.at ? (
                      <Button onClick={() => openRecord((item.at as { client: Client }).client, item.who)}>Client record</Button>
                    ) : (
                      // A full load, never a client-side one — see `/open`.
                      <a
                        href={`/open/${item.at.weddingId}?next=${encodeURIComponent(item.at.href)}`}
                        aria-label={`Sort it: ${item.who}, ${item.text}`}
                        className="rounded border border-charcoal/15 bg-parchment px-3 py-1.5 text-sm text-charcoal transition hover:border-gold"
                      >
                        Sort it
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {kept && (current.some((w) => w.role === "planner") || clients.length > 0) ? <AskCharis weddings={current} clients={clients} due={due} today={today} /> : null}
          {clashes.length === 0 ? null : (
            <ul aria-label="Same date" className="rounded-lg border border-danger/40 bg-danger-soft p-4 text-sm text-charcoal">
              {clashes.map((clash) => (
                <li key={clash.date}>
                  {clash.names.join(" and ")} are both on {longDate(clash.date, words)}.
                </li>
              ))}
            </ul>
          )}
          {listed.length + loose.length > 1 || find ? <TextField label="Find a couple" type="search" value={find} onChange={setFind} /> : null}
          {records("Enquiries and others", loose.filter((c) => c.content.stage !== "lost"))}
          {list("Coming up", coming)}
          {list("Done", done)}
          {records("Not going ahead", loose.filter((c) => c.content.stage === "lost"))}
          {tidied.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-sm text-slate">Tidied away ({tidied.length})</summary>
              <div className="mt-3">{records("Tidied away", tidied)}</div>
            </details>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            <Button tone="primary" icon={Plus} disabled={starting} onClick={() => void startClientWedding()}>
              Start a client’s wedding
            </Button>
            <Button icon={Plus} disabled={!kept} onClick={() => setShown({ client: newClient(null, ""), title: "New enquiry" })}>
              New enquiry
            </Button>
          </div>
          {clients.length > 0 ? <MoneyYear clients={clients} account={me} /> : null}
          {me ? <CalendarLink account={me} /> : null}
        </div>
      )}

      <BrandPanel open={branding} onClose={() => setBranding(false)} />
      <PaymentPanel open={paying} onClose={() => setPaying(false)} />
      <SuppliersPanel open={rolodex} onClose={() => setRolodex(false)} />
      <PlannerPagePanel open={building} onClose={() => setBuilding(false)} />
      <RecipePanel open={recipe} onClose={() => setRecipe(false)} />
      <MessagesPanel open={wording} onClose={() => setWording(false)} onSaved={setMessages} />
      <ClientPanel
        client={shown?.client ?? null}
        title={shown?.title ?? ""}
        account={me}
        listed={listed.some((w) => w.weddingId === shown?.client.weddingId)}
        onClose={() => setShown(null)}
        messages={messages}
        onSave={async (client) => {
          await save(client);
          setShown(null);
        }}
        onRemove={shown && clients.some((c) => c.id === shown.client.id) ? removeClient : undefined}
        onStart={startFromEnquiry}
      />
    </div>
  );
}
