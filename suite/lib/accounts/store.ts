/**
 * Where account/wedding membership lives, behind an interface: one real
 * implementation (Postgres, via the SQL functions in the accounts and roles
 * migrations) and one in-memory fake, so the rules in `handlers.ts` can be
 * tested without a database.
 *
 * The rules both hold to (20260928000001_roles.sql): a wedding has up to two
 * partners and one planner; an account is a partner in one wedding at most
 * and a planner in any number.
 */

export type Role = "partner" | "planner" | "assistant";

export interface WeddingRecord {
  id: string;
  createdAt: string;
}

export interface MemberRecord {
  userId: string;
  weddingId: string;
  role: Role;
  joinedAt: string;
}

/** A member with their address — what "who has access" shows. */
export interface PersonRecord {
  userId: string;
  email: string;
  role: Role;
  joinedAt: string;
}

export interface InviteRecord {
  id: string;
  weddingId: string;
  /** Who it was emailed to, or null for a link to share. Either way the link is the key. */
  invitedEmail: string | null;
  role: Role;
  token: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
}

export type AcceptReason =
  | "not-found"
  | "expired"
  | "already-accepted"
  | "wedding-full"
  | "already-in-a-wedding"
  | "already-a-member"
  | "inviter-gone";

export interface AcceptResult {
  accepted: boolean;
  reason: AcceptReason | null;
  weddingId: string | null;
}

export const ROLE_CAP: Record<Role, number> = { partner: 2, planner: 1, assistant: Infinity };

/**
 * Who may invite whom, as `create_invite` decides it: an assistant invites
 * nobody, only the planner invites an assistant, and once one of the couple
 * has joined the planner no longer invites the other.
 */
export function mayInvite(mine: Role, role: Role, partners: number): boolean {
  if (mine === "planner" && role === "partner") return partners === 0;
  return mine !== "assistant" && (role !== "assistant" || mine === "planner");
}

/**
 * Who may remove someone other than themselves, as `remove_member` decides
 * it: the couple their planner, the couple or the planner an assistant.
 */
export function mayRemove(mine: Role, target: Role): boolean {
  return (target === "planner" && mine === "partner") || (target === "assistant" && mine !== "assistant");
}

/**
 * Whether the wedding goes when `userId` leaves it, as `retire_wedding_if_unheld`
 * decides: with no partner or planner left, it is deleted and its assistants with it.
 */
export function retiresWhenLeft(members: ReadonlyArray<Pick<MemberRecord, "userId" | "role">>, userId: string): boolean {
  // A non-member is shown an empty list, which must not read as "last one out".
  return members.some((m) => m.userId === userId) && !members.some((m) => m.userId !== userId && m.role !== "assistant");
}

export interface AccountsStore {
  /** Throws if a partner wedding is asked for by someone who already has one. */
  createWedding(userId: string, role: Role): Promise<WeddingRecord>;
  /** Every wedding the account is on, in whichever role. */
  membershipsOf(userId: string): Promise<MemberRecord[]>;
  membersOf(weddingId: string): Promise<MemberRecord[]>;
  /** Throws unless `byUserId` is on the wedding. */
  peopleOf(weddingId: string, byUserId: string): Promise<PersonRecord[]>;
  /** Throws if the caller is not a member, or the role's places are taken. */
  createInvite(weddingId: string, byUserId: string, invitedEmail: string | null, role: Role): Promise<InviteRecord>;
  /**
   * `userId` is redundant with the real store's session-derived `auth.uid()`,
   * kept as an explicit parameter here because the in-memory fake has no
   * session to read it from — every caller (handlers.ts, supabaseStore.ts)
   * always has the acting user's id in hand already, so passing it costs
   * nothing.
   */
  acceptInvite(token: string, userId: string): Promise<AcceptResult>;
  /** Yourself from any wedding, or its planner by one of the couple. Throws otherwise. */
  /** `renewLinks` also gives the wedding's private links new addresses. */
  removeMember(weddingId: string, byUserId: string, userId: string, renewLinks: boolean): Promise<void>;
  deleteAccount(userId: string): Promise<void>;
}

export function memoryStore(): AccountsStore {
  const weddings = new Map<string, WeddingRecord>();
  let members: MemberRecord[] = [];
  const invites = new Map<string, InviteRecord>(); // keyed by token
  const emails = new Map<string, string>(); // userId -> email, seeded by tests

  const now = () => new Date().toISOString();
  const count = (weddingId: string, role: Role) =>
    members.filter((m) => m.weddingId === weddingId && m.role === role).length;
  const isPartnerSomewhere = (userId: string) => members.some((m) => m.userId === userId && m.role === "partner");
  const onWedding = (weddingId: string, userId: string) =>
    members.find((m) => m.weddingId === weddingId && m.userId === userId);
  const leave = (weddingId: string, userId: string) => {
    const retires = retiresWhenLeft(members.filter((m) => m.weddingId === weddingId), userId);
    members = members.filter((m) => !(m.weddingId === weddingId && m.userId === userId));
    if (retires) {
      members = members.filter((m) => m.weddingId !== weddingId);
      weddings.delete(weddingId);
    }
  };

  return {
    async createWedding(userId, role) {
      if (role === "assistant") throw new Error("a wedding is started by one of the couple or a planner");
      if (role === "partner" && isPartnerSomewhere(userId)) throw new Error("already has a wedding");
      const wedding: WeddingRecord = { id: crypto.randomUUID(), createdAt: now() };
      weddings.set(wedding.id, wedding);
      members.push({ userId, weddingId: wedding.id, role, joinedAt: now() });
      return wedding;
    },

    async membershipsOf(userId) {
      return members.filter((m) => m.userId === userId);
    },

    async membersOf(weddingId) {
      return members.filter((m) => m.weddingId === weddingId);
    },

    async peopleOf(weddingId, byUserId) {
      if (!onWedding(weddingId, byUserId)) throw new Error("not a member of that wedding");
      return members
        .filter((m) => m.weddingId === weddingId)
        .map((m) => ({ userId: m.userId, email: emails.get(m.userId) ?? "", role: m.role, joinedAt: m.joinedAt }));
    },

    async createInvite(weddingId, byUserId, invitedEmail, role) {
      const by = onWedding(weddingId, byUserId);
      if (!by) throw new Error("not a member of that wedding");
      if (!mayInvite(by.role, role, count(weddingId, "partner"))) throw new Error(`a ${by.role} cannot invite a ${role}`);
      if (count(weddingId, role) >= ROLE_CAP[role]) throw new Error(`no ${role} place left`);
      const invite: InviteRecord = {
        id: crypto.randomUUID(),
        weddingId,
        invitedEmail: invitedEmail?.toLowerCase() ?? null,
        role,
        token: crypto.randomUUID().replace(/-/g, ""),
        createdBy: byUserId,
        createdAt: now(),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        acceptedAt: null,
      };
      invites.set(invite.token, invite);
      return invite;
    },

    async acceptInvite(token, userId) {
      const invite = invites.get(token);
      if (!invite) return { accepted: false, reason: "not-found", weddingId: null };
      const no = (reason: AcceptReason): AcceptResult => ({
        accepted: false,
        reason,
        weddingId: invite.weddingId,
      });

      if (invite.acceptedAt) return no("already-accepted");
      if (new Date(invite.expiresAt).getTime() < Date.now()) return no("expired");
      if (onWedding(invite.weddingId, userId)) return no("already-a-member");
      if (count(invite.weddingId, invite.role) >= ROLE_CAP[invite.role]) return no("wedding-full");
      const inviter = onWedding(invite.weddingId, invite.createdBy);
      if (!inviter || inviter.joinedAt > invite.createdAt || (invite.role === "assistant" && inviter.role !== "planner")) return no("inviter-gone");
      if (invite.role === "partner" && isPartnerSomewhere(userId)) return no("already-in-a-wedding");

      members.push({ userId, weddingId: invite.weddingId, role: invite.role, joinedAt: now() });
      invite.acceptedAt = now();
      return { accepted: true, reason: null, weddingId: invite.weddingId };
    },

    async removeMember(weddingId, byUserId, userId) {
      const target = onWedding(weddingId, userId);
      if (!target) throw new Error("not a member of that wedding");
      const by = onWedding(weddingId, byUserId);
      if (userId !== byUserId && !(by && mayRemove(by.role, target.role))) {
        throw new Error("only the couple can remove their planner, and only the couple or the planner an assistant");
      }
      leave(weddingId, userId);
      if (target.role === "planner" && by?.role === "partner") {
        for (const m of members.filter((m) => m.weddingId === weddingId && m.role === "assistant" && m.joinedAt >= target.joinedAt)) leave(weddingId, m.userId);
      }
    },

    async deleteAccount(userId) {
      for (const m of members.filter((m) => m.userId === userId)) leave(m.weddingId, userId);
    },

    // test-only seams, not part of the interface real Postgres implements —
    // the handler tests call these directly on the object memoryStore()
    // returns. (`_expire` stands in for waiting fourteen days; Postgres has
    // its own `expires_at` column to update instead.)
    _seedEmail(userId: string, email: string) {
      emails.set(userId, email);
    },
    _expire(token: string) {
      const invite = invites.get(token);
      if (invite) invite.expiresAt = new Date(0).toISOString();
    },
  } as AccountsStore & { _seedEmail(userId: string, email: string): void; _expire(token: string): void };
}
