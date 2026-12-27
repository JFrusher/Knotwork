import { weddingState, type WeddingState } from "@/lib/model/weddingState";
import type { DocumentStore } from "@/lib/documents/store";
import { mayInvite, mayRemove, ROLE_CAP, type AccountsStore, type Role } from "./store";

interface Reply {
  status: number;
  body: unknown;
}

const ok = (body: unknown): Reply => ({ status: 200, body });
const conflict = (message: string, extra: Record<string, unknown> = {}): Reply => ({
  status: 409,
  body: { error: message, ...extra },
});
const forbidden = (message: string): Reply => ({ status: 403, body: { error: message } });
const notFound = (message: string): Reply => ({ status: 404, body: { error: message } });

export async function createWeddingHandler(store: AccountsStore, userId: string, role: Role): Promise<Reply> {
  const memberships = await store.membershipsOf(userId);
  if (role === "partner" && memberships.some((m) => m.role === "partner")) {
    return conflict("You already have a wedding of your own.");
  }
  const wedding = await store.createWedding(userId, role);
  return ok({ weddingId: wedding.id });
}

/**
 * A first sign-in starts the couple's wedding. Anyone already on one — a
 * returning partner, a planner with clients — is left exactly as they are.
 */
export async function firstSignInHandler(store: AccountsStore, userId: string): Promise<Reply> {
  if ((await store.membershipsOf(userId)).length > 0) return ok({ weddingId: null });
  return createWeddingHandler(store, userId, "partner");
}

/** One wedding in the account's list: enough to recognise it and switch to it. */
export interface WeddingListing {
  weddingId: string;
  role: Role;
  names: string;
  date: string;
  /** When its document was last saved, or null before the first save. */
  savedAt: string | null;
}

/** A listing with how it stands, for a planner's list of clients. */
export interface WeddingListingWithState extends WeddingListing {
  state: WeddingState;
}

/**
 * Every wedding the account is on, named from its own document. With `today`
 * (the asker's own date) each also says how it stands — what is left and
 * money owed — which needs the whole document; without it only the event part
 * is read, which is all the wedding switcher needs.
 */
export async function listWeddingsHandler(
  accounts: AccountsStore,
  documents: DocumentStore,
  userId: string,
  today: string | null,
): Promise<Reply> {
  const memberships = await accounts.membershipsOf(userId);
  const weddings = await Promise.all(
    memberships.map(async (m) => {
      const record = today === null ? null : await documents.getDocument(m.weddingId);
      const lean = today === null ? await documents.eventOf(m.weddingId) : null;
      const event = (record?.document ?? { event: lean?.event }) as { event?: { coupleNames?: string; date?: string } };
      const listing: WeddingListing = {
        weddingId: m.weddingId,
        role: m.role,
        names: event.event?.coupleNames ?? "",
        date: event.event?.date ?? "",
        savedAt: record?.updatedAt ?? lean?.updatedAt ?? null,
      };
      return today === null ? listing : { ...listing, state: weddingState(record?.document ?? null, today) };
    }),
  );
  return ok({ weddings, me: userId });
}

export async function createInviteHandler(
  store: AccountsStore,
  weddingId: string,
  byUserId: string,
  invitedEmail: string | null,
  role: Role,
): Promise<Reply> {
  const members = await store.membersOf(weddingId);
  const by = members.find((m) => m.userId === byUserId);
  if (!by) return forbidden("You are not a member of that wedding.");
  if (!mayInvite(by.role, role, 0)) {
    return forbidden(by.role === "assistant" ? "An assistant cannot invite anyone." : "Only the planner can invite an assistant.");
  }
  if (members.filter((m) => m.role === role).length >= ROLE_CAP[role]) {
    return conflict(role === "partner" ? "This wedding already has both of its couple." : "This wedding already has a planner.");
  }
  if (!mayInvite(by.role, role, members.filter((m) => m.role === "partner").length)) {
    return forbidden("Once one of the couple has joined, they invite their partner.");
  }
  const invite = await store.createInvite(weddingId, byUserId, invitedEmail, role);
  return ok({ token: invite.token, expiresAt: invite.expiresAt });
}

export async function acceptInviteHandler(
  store: AccountsStore,
  token: string,
  userId: string,
): Promise<Reply> {
  // No lookup before the accept: the invitee can't read their own invite row
  // (RLS shows `invites` only to whoever created them), so `acceptInvite`
  // answers "no such token" itself, as one more rejection reason.
  const result = await store.acceptInvite(token, userId);
  if (result.accepted) return ok({ weddingId: result.weddingId });
  if (result.reason === "not-found") return notFound("That invite does not exist.");

  const messages: Record<string, string> = {
    expired: "That invite has expired. Ask for a new one.",
    "already-accepted": "That invite was already used.",
    "wedding-full": "That place on the wedding has been taken already.",
    "already-in-a-wedding":
      "You already have a wedding of your own, and one of the couple is on one at a time. If your partner sent this, one of you has to leave theirs first, then join the other’s. If a planner sent it, you can invite them to yours instead, as “Your planner”, in Settings.",
    "already-a-member": "You are already on this wedding.",
    "inviter-gone": "Whoever sent this invite is no longer on the wedding. Ask the couple or their planner for a new one.",
  };
  return conflict(messages[result.reason ?? ""] ?? "That invite could not be accepted.", {
    reason: result.reason,
  });
}

/** Who has access to a wedding. Only its own members may ask. */
export async function peopleHandler(store: AccountsStore, weddingId: string, byUserId: string): Promise<Reply> {
  const members = await store.membersOf(weddingId);
  if (!members.some((m) => m.userId === byUserId)) return forbidden("You are not a member of that wedding.");
  return ok({ people: await store.peopleOf(weddingId, byUserId) });
}

/**
 * Leaving a wedding, the couple removing their planner, or the couple or the
 * planner removing an assistant. Nobody removes one of the couple: whose
 * plans these are is theirs to decide.
 */
export async function removeMemberHandler(
  store: AccountsStore,
  weddingId: string,
  byUserId: string,
  userId: string,
  renewLinks = false,
): Promise<Reply> {
  const members = await store.membersOf(weddingId);
  const by = members.find((m) => m.userId === byUserId);
  const target = members.find((m) => m.userId === userId);
  if (!by || !target) return notFound("That person is not on this wedding.");
  if (userId !== byUserId && !mayRemove(by.role, target.role)) {
    return forbidden(
      target.role === "assistant" ? "Only the couple or their planner can remove an assistant." : "Only the couple can remove their planner.",
    );
  }
  await store.removeMember(weddingId, byUserId, userId, renewLinks);
  return ok({});
}

export async function deleteAccountHandler(store: AccountsStore, userId: string): Promise<Reply> {
  await store.deleteAccount(userId);
  return ok({});
}
