"use client";

import { useCallback, useEffect, useState } from "react";
import { Link2, LogOut, UserMinus, UserPlus } from "lucide-react";
import type { PersonRecord, Role } from "@/lib/accounts/store";
import { mayInvite, mayRemove, ROLE_CAP } from "@/lib/accounts/store";
import { closeWedding } from "@/lib/store/openWedding";
import { Button, TextField } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { EYEBROW } from "@/components/ui/eyebrow";

const ROLE_NAME: Record<Role, string> = { partner: "One of the couple", planner: "Planner", assistant: "Assistant" };
/** How the invite form offers each role, to whoever may send it. */
const INVITE_AS: Record<Role, string> = { partner: "One of the couple", planner: "Your planner", assistant: "Your assistant" };
/** The order people are listed and roles offered in: the couple, their planner, the planner's assistants. */
const ROLES: readonly Role[] = ["partner", "planner", "assistant"];

async function readJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

/**
 * Who has access to the wedding open here, and asking someone else in.
 *
 * The couple always sees everyone who can read their plans, and can remove
 * their planner or an assistant; the planner can remove an assistant. An
 * assistant invites and removes nobody. Anyone can leave.
 */
export function WeddingPeople({
  weddingId,
  me,
  onNotice,
}: {
  weddingId: string;
  me: string;
  onNotice: (text: string, tone: "ok" | "error") => void;
}) {
  const [people, setPeople] = useState<PersonRecord[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("partner");
  const confirm = useConfirm();

  const load = useCallback(async () => {
    const response = await fetch(`/api/accounts/members?wedding=${encodeURIComponent(weddingId)}`);
    const body = await readJson<{ people?: PersonRecord[]; error?: string }>(response);
    if (response.ok && body?.people) setPeople(body.people);
    else onNotice(body?.error ?? "Could not load who has access.", "error");
  }, [weddingId, onNotice]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!people) return <p className="text-sm text-slate">Loading who has access…</p>;

  const mine = people.find((p) => p.userId === me);
  const full = (r: Role) => people.filter((p) => p.role === r).length >= ROLE_CAP[r];
  const offered = ROLES.filter((r) => mine && mayInvite(mine.role, r));
  const open = offered.filter((r) => !full(r));
  const listed = [...people].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  const inviteRole = open.includes(role) ? role : open[0];

  async function remove(person: PersonRecord) {
    const leaving = person.userId === me;
    const yes = await confirm(
      leaving
        ? {
            title: "Leave this wedding?",
            body: "You lose access to it, and its copy on this device is removed. Anyone else on it keeps it; if you are the last, it is deleted.",
            action: "Leave",
            tone: "danger",
          }
        : {
            title: `Remove ${person.email}?`,
            body: "They lose access at once, on every device.",
            action: "Remove",
            tone: "danger",
          },
    );
    if (!yes) return;
    const response = await fetch("/api/accounts/members", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weddingId, userId: person.userId }),
    });
    const body = await readJson<{ error?: string }>(response);
    if (!response.ok) {
      onNotice(body?.error ?? "That could not be done.", "error");
      return;
    }
    if (leaving) {
      await closeWedding();
      window.location.assign("/");
      return;
    }
    onNotice(`${person.email} no longer has access.`, "ok");
    await load();
  }

  /** Emailed when there is an address; otherwise a link to send however they like. */
  async function invite(to: string | null) {
    if (!inviteRole) return;
    const response = await fetch("/api/accounts/invite", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weddingId, role: inviteRole, ...(to ? { email: to } : {}) }),
    });
    const body = await readJson<{ error?: string; token?: string }>(response);
    if (!response.ok || !body?.token) {
      onNotice(body?.error ?? "Could not make the invite.", "error");
      return;
    }
    if (to) {
      onNotice(`Invite sent to ${to}.`, "ok");
      setEmail("");
      return;
    }
    const link = `${window.location.origin}/invite/${body.token}`;
    // The invite exists either way: a refused clipboard still shows the link to copy by hand.
    const copied = await navigator.clipboard.writeText(link).then(() => true, () => false);
    onNotice(`${copied ? "Invite link copied" : "Copy this invite link"}: ${link} — it works once, for 14 days.`, "ok");
  }

  return (
    <>
      <section className="space-y-3 border-t border-charcoal/10 pt-6 first:border-t-0 first:pt-0">
        <h2 className={`text-slate ${EYEBROW}`}>Who has access</h2>
        <ul className="space-y-2">
          {listed.map((person) => (
            <li key={person.userId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <span className="text-charcoal">{person.email}</span>
                <span className="text-slate">
                  {" "}
                  · {ROLE_NAME[person.role]}
                  {person.userId === me ? " (you)" : ""}
                </span>
              </span>
              {person.userId === me ? (
                <Button icon={LogOut} onClick={() => void remove(person)}>
                  Leave
                </Button>
              ) : mine && mayRemove(mine.role, person.role) ? (
                <Button icon={UserMinus} tone="danger" onClick={() => void remove(person)}>
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {inviteRole ? (
        <section className="space-y-3 border-t border-charcoal/10 pt-6">
          <h2 className={`text-slate ${EYEBROW}`}>Invite someone</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void invite(email);
            }}
            className="space-y-3"
          >
            <fieldset className="space-y-1">
              <legend className="mb-1 text-sm text-slate">As</legend>
              {offered.map((r) => (
                <label key={r} className={`flex items-center gap-2 text-sm ${full(r) ? "text-slate/60" : "text-charcoal"}`}>
                  <input
                    type="radio"
                    name="invite-role"
                    value={r}
                    checked={inviteRole === r}
                    disabled={full(r)}
                    onChange={() => setRole(r)}
                  />
                  {INVITE_AS[r]}
                  {full(r) ? " — already on the wedding" : ""}
                </label>
              ))}
            </fieldset>
            <Button onClick={() => void invite(null)} tone="primary" icon={Link2}>
              Copy an invite link
            </Button>
            <p className="text-sm text-slate">Send it by text, WhatsApp, anywhere. Or we can email it:</p>
            <TextField label="Their email" type="email" value={email} onChange={setEmail} placeholder="name@example.com" />
            <Button onClick={() => void invite(email)} icon={UserPlus} disabled={!email}>
              Email the invite
            </Button>
          </form>
        </section>
      ) : null}
    </>
  );
}
