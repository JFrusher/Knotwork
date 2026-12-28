"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { readCrew, readQuotes } from "@/lib/model/slices";
import { money, type Payment } from "@/lib/money/money";
import type { Quote, Team } from "@/lib/model/types";
import { drinksEstimate } from "@/lib/money/drinks";
import { daysUntil, longDate, todayIso } from "@/lib/dates";
import { applyQuote, changeBudget, changePlan, changeQuotes, changeTeam, type QuoteChoice, type TeamMoney } from "@/lib/money/edit";
import { BudgetPlan } from "./BudgetPlan";
import { Quotes } from "./Quotes";
import { SupplierFiles } from "./SupplierFiles";
import { useMember } from "@/components/shell/SharedFiles";
import { Button, Empty } from "@/components/ui/controls";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { NumberInput } from "@/components/ui/NumberInput";
import { EYEBROW } from "@/components/ui/eyebrow";
import { useCash } from "@/lib/money/useCash";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal tabular-nums focus:border-gold";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function storedCrew(): Record<string, unknown> {
  const { raw } = useKnotworkStore.getState();
  return isRecord(raw["crew"]) ? raw["crew"] : {};
}

/**
 * What the wedding costs, what has been paid, and what is still to pay.
 *
 * The one place money is changed: each supplier's cost and deposit, the dates
 * they were paid and fall due, and the budget. Delegation keeps who the
 * suppliers are and what they do. Like the Guests page it keeps no copy — it
 * reads the crew and writes it, on the one undo stack.
 */
export function MoneyPage() {
  const cash = useCash();
  const status = useKnotworkStore((s) => s.status);
  const doc = useKnotworkStore((s) => s.doc);
  const member = useMember();
  // Counts uploads, to read the list of files again after one.
  const [uploads, setUploads] = useState(0);

  const crew = readCrew(doc);
  const accounts = useMemo(() => money(crew), [crew]);
  const drinks = drinksEstimate(doc);
  const today = todayIso();

  if (status !== "ready") return <div className="mx-auto mt-10 h-40 max-w-5xl animate-pulse rounded-lg bg-stone" />;

  const write = (next: Record<string, unknown>, label: string) =>
    useKnotworkStore.getState().setSlice("crew", next, { label });
  const writeQuotes = (quotes: Quote[], label: string) => {
    const { raw, setSlice } = useKnotworkStore.getState();
    setSlice("quotes", changeQuotes(isRecord(raw["quotes"]) ? raw["quotes"] : {}, quotes), { label });
  };
  /** The money and which supplier it went to are one step, so one undo takes both back. */
  const applyToBudget = (quote: Quote, choice: QuoteChoice) => {
    const { raw, setSlices } = useKnotworkStore.getState();
    const used = applyQuote(storedCrew(), quote, choice);
    const quotes = readQuotes(doc).map((q) => (q.id === quote.id ? { ...q, teamId: used.teamId, ...(used.jobId ? { jobId: used.jobId } : {}) } : q));
    setSlices([["crew", used.crew], ["quotes", changeQuotes(isRecord(raw["quotes"]) ? raw["quotes"] : {}, quotes)]], { label: "using a quote" });
  };
  const change = (teamId: string, what: TeamMoney) => write(changeTeam(storedCrew(), teamId, what), "money");
  const paid = (payment: Payment) =>
    change(payment.teamId, payment.kind === "deposit" ? { depositPaidOn: today } : { balancePaidOn: today });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <ToolUndo />

      <h1 className="font-display text-3xl text-charcoal">Money</h1>
      <p className="mt-1 text-sm text-slate">What the suppliers cost, what has been paid, and what is still to pay.</p>

      <section aria-label="In all" data-tour="money.totals" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-charcoal/10 bg-parchment p-4">
          <span aria-hidden className={`block text-slate ${EYEBROW}`}>
            Budget
          </span>
          <NumberInput
            label="Budget"
            value={accounts.budget}
            step={0.01}
            onCommit={(budget) => write(changeBudget(storedCrew(), budget), "the budget")}
            className={`${CONTROL} mt-2 w-full text-2xl`}
          />
        </div>
        <Figure label="Committed" value={cash(accounts.committed)}>
          {accounts.left === null ? null : accounts.left < 0 ? (
            <span className="text-danger">{cash(-accounts.left)} over the budget</span>
          ) : (
            `${cash(accounts.left)} of the budget left`
          )}
        </Figure>
        <Figure label="Paid" value={cash(accounts.paid)} />
        <Figure label="Still to pay" value={cash(accounts.owed)} />
      </section>

      {drinks === null ? null : (
        // Planned, so it is counted against the budget and nowhere else.
        <p className="mt-3 text-sm text-slate">
          Drinks, estimated by the{" "}
          <Link href="/bar" className="underline">
            Bar
          </Link>
          : about {cash(Math.round(drinks))}, planned rather than committed or paid.
          {accounts.left === null
            ? null
            : accounts.left - drinks < 0
              ? ` With them, ${cash(Math.round(drinks - accounts.left))} over the budget.`
              : ` With them, ${cash(Math.round(accounts.left - drinks))} of the budget left.`}
        </p>
      )}

      <BudgetPlan plan={crew.plan} budget={accounts.budget} write={(plan, label) => write(changePlan(storedCrew(), plan), label)} />

      <Quotes
        quotes={readQuotes(doc)}
        crew={crew}
        today={today}
        write={writeQuotes}
        use={applyToBudget}
        member={member}
        onKept={() => setUploads((n) => n + 1)}
      />

      {crew.teams.length === 0 ? (
        <div className="mt-10">
          <Empty>
            No suppliers yet. They are added in{" "}
            <Link href="/delegation" className="underline">
              Delegation
            </Link>
            , with the jobs they do; their costs are kept here.
          </Empty>
        </div>
      ) : (
        <>
          {/* On a phone each supplier's row says what is owed, and holds Paid today. */}
          <section aria-labelledby="to-pay" className="mt-10 max-lg:hidden">
            <h2 id="to-pay" className={`mb-3 text-slate ${EYEBROW}`}>
              To pay
            </h2>
            {accounts.toPay.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-slate">
                <Check size={16} aria-hidden className="text-ok" />
                {accounts.suppliers.length === 0 ? "No costs agreed yet — add one below." : "Everything agreed has been paid."}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {accounts.toPay.map((payment) => {
                  const days = payment.dueOn ? daysUntil(payment.dueOn, today) : null;
                  return (
                    <li
                      key={`${payment.teamId}-${payment.kind}`}
                      className="flex flex-wrap items-center gap-3 rounded border border-charcoal/10 bg-parchment px-4 py-2 text-sm"
                    >
                      <span className={`w-full sm:w-40 ${days !== null && days < 0 ? "text-danger" : "text-slate"}`}>
                        {payment.dueOn ? `${days !== null && days < 0 ? "Was due" : "Due"} ${longDate(payment.dueOn)}` : "No date"}
                      </span>
                      <span className="min-w-0 flex-1 text-charcoal">
                        {payment.team} — {payment.kind}
                      </span>
                      <span className="text-charcoal tabular-nums">{cash(payment.amount)}</span>
                      <Button onClick={() => paid(payment)}>Paid today</Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="suppliers" className="mt-10">
            <h2 id="suppliers" className={`mb-3 text-slate ${EYEBROW}`}>
              Suppliers
            </h2>
            <div data-tour="money.suppliers" className="overflow-x-auto rounded-lg border border-charcoal/10">
              <table className="w-full text-left text-sm max-lg:block">
                <thead className="bg-stone/60 text-xs tracking-wide text-slate uppercase max-lg:sr-only">
                  <tr>
                    {["Supplier", "Cost", "Deposit", "Deposit paid", "Balance", "Balance due", "Balance paid"].map((heading) => (
                      <th key={heading} scope="col" className="px-3 py-2 font-normal">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="max-lg:block">
                  {crew.teams.map((team) => (
                    <SupplierRow
                      key={team.id}
                      team={team}
                      balance={accounts.suppliers.find((s) => s.team.id === team.id)?.balance ?? null}
                      toPay={accounts.toPay.filter((payment) => payment.teamId === team.id)}
                      change={(what) => change(team.id, what)}
                      paid={paid}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate">
              Suppliers, and what they do on the day, are kept in{" "}
              <Link href="/delegation" className="underline">
                Delegation
              </Link>
              . A team with no cost is friends doing a job, and counts for nothing here.
            </p>
          </section>
        </>
      )}

      {member ? <SupplierFiles key={`${member.wedding}:${member.account}:${uploads}`} {...member} teams={crew.teams} /> : null}
    </div>
  );
}

/** A row of the table on a laptop. On a phone, the name, what is owed and the cost, with the rest opened by the name. */
function SupplierRow({
  team,
  balance,
  toPay,
  change,
  paid,
}: {
  team: Team;
  balance: number | null;
  toPay: Payment[];
  change: (what: TeamMoney) => void;
  paid: (payment: Payment) => void;
}) {
  const [open, setOpen] = useState(false);
  const cash = useCash();
  const owed = toPay.reduce((sum, payment) => sum + payment.amount, 0);
  const due = toPay.map((payment) => payment.dueOn).filter(Boolean).sort()[0];
  const late = due !== undefined && daysUntil(due, todayIso()) < 0;
  const status =
    owed > 0 ? `${cash(owed)} to pay${due ? ` ${late ? "— was due" : "by"} ${longDate(due)}` : ""}` : team.cost === null ? "No cost" : "Paid in full";
  const folded = open ? "max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-3" : "max-lg:hidden";
  const label = "text-xs text-slate lg:hidden";
  return (
    <tr className="border-t border-charcoal/10 max-lg:block">
      <th scope="row" className="px-3 py-1.5 font-normal text-charcoal max-lg:block">
        <span className="max-lg:hidden">{team.name}</span>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left lg:hidden">
          <span className="min-w-0">
            {team.name}
            <span className={`block text-xs ${late ? "text-danger" : "text-slate"}`}>{status}</span>
          </span>
          <span className="shrink-0 tabular-nums">{team.cost === null ? "Add" : cash(team.cost)} <span aria-hidden>{open ? "▾" : "›"}</span></span>
        </button>
      </th>
      <td className={`px-3 py-1.5 ${folded}`}>
        <span className={label}>Cost</span>
        <NumberInput label={`${team.name}: cost`} step={0.01} value={team.cost} onCommit={(cost) => change({ cost })} className={`${CONTROL} w-24`} />
      </td>
      <td className={`px-3 py-1.5 ${folded}`}>
        <span className={label}>Deposit</span>
        <NumberInput label={`${team.name}: deposit`} step={0.01} value={team.deposit} onCommit={(deposit) => change({ deposit })} className={`${CONTROL} w-24`} />
      </td>
      <td className={`px-3 py-1.5 ${folded}`}>
        <span className={label}>Deposit paid</span>
        <DateInput label={`${team.name}: deposit paid on`} value={team.depositPaidOn} onChange={(depositPaidOn) => change({ depositPaidOn })} />
      </td>
      <td className={`px-3 py-1.5 text-charcoal tabular-nums ${folded}`}>
        <span className={label}>Balance</span>
        <span>
          {balance === null ? "—" : cash(balance)}
          {team.cost !== null && (team.deposit ?? 0) > team.cost ? <span className="block text-xs text-danger">The deposit is more than the cost</span> : null}
        </span>
      </td>
      <td className={`px-3 py-1.5 ${folded}`}>
        <span className={label}>Balance due</span>
        <DateInput label={`${team.name}: balance due on`} value={team.balanceDueOn} onChange={(balanceDueOn) => change({ balanceDueOn })} />
      </td>
      <td className={`px-3 py-1.5 ${folded}`}>
        <span className={label}>Balance paid</span>
        <DateInput label={`${team.name}: balance paid on`} value={team.balancePaidOn} onChange={(balancePaidOn) => change({ balancePaidOn })} />
      </td>
      {open && toPay.length > 0 ? (
        <td className="flex flex-wrap gap-2 px-3 py-2 lg:hidden">
          {toPay.map((payment) => (
            <Button key={payment.kind} onClick={() => paid(payment)}>
              {payment.kind === "deposit" ? "Deposit" : "Balance"} paid today
            </Button>
          ))}
        </td>
      ) : null}
    </tr>
  );
}

function Figure({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-charcoal/10 bg-parchment p-4">
      <span className={`block text-slate ${EYEBROW}`}>{label}</span>
      <span className="mt-2 block text-2xl text-charcoal tabular-nums">{value}</span>
      {children ? <span className="mt-1 block text-xs text-slate">{children}</span> : null}
    </div>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <input type="date" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className={CONTROL} />;
}
