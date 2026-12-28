"use client";

import { useCallback, useEffect, useState } from "react";
import { Link2, LogOut, UserMinus } from "lucide-react";
import type { PersonRecord, Role } from "@/lib/accounts/store";
import { mayInvite, mayRemove, ROLE_CAP } from "@/lib/accounts/store";
import { createInviteLink } from "@/lib/accounts/inviteLink";
import { CopyButton } from "@/components/guests/CopyButton";
import { closeWedding } from "@/lib/store/openWedding";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { reportError } from "@/lib/sentry/report";
import { useGuestLink } from "@/lib/share/guestLink";
import { useSiteLink } from "@/lib/site/link";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useHelperLinks } from "@/lib/helpers/links";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { Button } from "@/components/ui/controls";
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
  const [role, setRole] = useState<Role>("partner");
  const confirm = useConfirm();
  // Kept with the role it was made for: a partner's link must never be sent as a planner's.
  const [made, setMade] = useState<{ role: Role; link: string } | null>(null);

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
  const partners = people.filter((p) => p.role === "partner").length;
  const offered = ROLES.filter((r) => mine && mayInvite(mine.role, r, partners));
  const open = offered.filter((r) => !full(r));
  const listed = [...people].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  const inviteRole = open.includes(role) ? role : open[0];

  async function remove(person: PersonRecord) {
    const leaving = person.userId === me;
    // Said as the rule, not from this list: one may have joined since it was read.
    const takesAssistants = !leaving && person.role === "planner";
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
            body: `They lose access at once, on every device.${takesAssistants ? " So do any assistants who joined after them." : ""} They may still have your private links. New links stop the old ones, and any printed QR codes, from working.`,
            action: "Remove and make new links",
            alternative: "Remove, keep links",
            tone: "danger",
          },
    );
    if (!yes) return;
    const renewLinks = !leaving && yes === true;
    // Hearing of it before the answer arrives must not move this page on with the copy still here to be removed.
    const stay = () => {
      if (!leaving) return;
      useKnotworkStore.setState({ away: false });
      // Whatever was typed or announced meanwhile was held back: a start sends the one and fetches the other.
      void useKnotworkStore.getState().startCloudSync();
    };
    if (leaving) useKnotworkStore.setState({ away: "leaving" });
    const response = await fetch("/api/accounts/members", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weddingId, userId: person.userId, renewLinks }),
    }).catch((cause: unknown) => {
      stay();
      throw cause;
    });
    const body = await readJson<{ error?: string }>(response);
    if (!response.ok) {
      stay();
      onNotice(body?.error ?? "That could not be done.", "error");
      return;
    }
    if (leaving) {
      // The page has nothing left to save, so there is no going back to it, only on.
      while (true) {
        try {
          await closeWedding(weddingId);
          break;
        } catch (cause) {
          reportError(cause, "removing a left wedding from this device");
          const again = await confirm({
            title: "Its copy is still on this device",
            body: "You have left the wedding, but its copy on this device could not be removed. If trying again does not help, clearing this site's data in your browser removes it.",
            action: "Try again",
          });
          if (!again) break;
        }
      }
      window.location.assign("/");
      return;
    }
    // Any link already read on this device still has its old address.
    if (renewLinks) for (const links of [useGuestLink, useSiteLink, useRsvpLinks, useHelperLinks, useSupplierLinks]) void links.getState().load(weddingId);
    onNotice(`${person.email} no longer has access.${takesAssistants ? " Nor do any assistants who joined after them." : ""}${renewLinks ? " Your private links are new: send or print them again." : ""}`, "ok");
    await load();
  }

  /** A link to send however they like. It is not emailed: the invitee signs in themselves, in their own browser. */
  async function invite() {
    if (!inviteRole) return;
    let link: string;
    try {
      link = await createInviteLink(weddingId, inviteRole);
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : String(cause), "error");
      return;
    }
    setMade({ role: inviteRole, link });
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
          <div className="space-y-3">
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
            <Button onClick={() => void invite()} tone="primary" icon={Link2}>
              Copy an invite link
            </Button>
            <p className="text-sm text-slate">Send it by text, WhatsApp, email, anywhere.</p>
            {made?.role === inviteRole ? <div className="flex flex-wrap gap-2"><CopyButton text={made.link} label="Copy it again" /></div> : null}
          </div>
        </section>
      ) : null}
    </>
  );
}
