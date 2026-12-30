import { createHash, randomBytes } from 'node:crypto';
import {
  and,
  ASSIGNABLE_ROLES,
  count,
  eq,
  inArray,
  schema,
  sql,
  type Database,
  type Tx,
} from '@comprobify/db';
import { z } from 'zod';
import { agreementsAccepted } from '../agreements';
import { copyMasterData, countMasterData, type MasterData } from '../masterdata';
import { loadEntitlements } from '../entitlements';
import { auditActor, recordAudit } from '../audit';
import type { RateLimiter } from '../identity';
import type { Jobs } from '../jobs';
import {
  DomainError,
  requirePermission,
  requireWithinLimit,
  type ActorContext,
  type Clock,
} from '../kernel';
import { pairOf, type Pair } from './pair';
import type { Role } from './roles';
import { setStartingSequentials, type startingSequentialInput } from './settings';

const INVITATION_DAYS = 7;
const assignableRole = z.enum(ASSIGNABLE_ROLES);
const email = z
  .email()
  .max(254)
  .transform((value) => value.trim().toLowerCase());

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

// FR-USR-1: seats are the real organization's active members, plus its pending
// invitations when inviting, so invitations can't overrun the USERS limit.
async function seatsUsed(
  tx: Tx['db'],
  realTenantId: string,
  pendingAt: Date | null,
): Promise<number> {
  const { memberships, invitations } = schema;
  const [members] = await tx
    .select({ n: count() })
    .from(memberships)
    .where(and(eq(memberships.tenantId, realTenantId), eq(memberships.active, true)));
  if (!pendingAt) return members!.n;
  const [pending] = await tx
    .select({ n: count() })
    .from(invitations)
    .where(
      sql`${invitations.tenantId} = ${realTenantId} AND ${invitations.acceptedAt} IS NULL AND ${invitations.revokedAt} IS NULL AND ${invitations.expiresAt} > ${pendingAt}`,
    );
  return members!.n + pending!.n;
}

// ADR-010: every membership change lands in the organization and its twin together.
async function writeMembership(
  tx: Tx['db'],
  pair: Pair,
  userId: string,
  change: { role?: Role; active: boolean },
): Promise<void> {
  const { memberships } = schema;
  for (const tenantId of [pair.realTenantId, pair.twinTenantId]) {
    if (!tenantId) continue;
    await tx
      .insert(memberships)
      .values({ tenantId, userId, role: change.role ?? 'VIEWER', active: change.active })
      .onConflictDoUpdate({
        target: [memberships.tenantId, memberships.userId],
        set: { ...(change.role ? { role: change.role } : {}), active: change.active },
      });
  }
}

async function targetMembership(tx: Tx['db'], tenantId: string, userId: string) {
  const { memberships } = schema;
  const [row] = await tx
    .select()
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)));
  return row;
}

// Neither the owner nor yourself: ownership is transferred, and an admin can't lock themselves out.
function guardTarget(
  ctx: ActorContext,
  membership: { role: Role; active: boolean } | undefined,
  userId: string,
) {
  if (!membership?.active)
    throw new DomainError('NOT_A_MEMBER', 'Not a member of this organization');
  if (membership.role === 'OWNER')
    throw new DomainError('OWNER_PROTECTED', 'The owner can only be changed by a transfer');
  if (userId === ctx.userId)
    throw new DomainError('CANNOT_CHANGE_SELF', 'You cannot change your own membership');
}

export type MemberRow = {
  userId: string;
  name: string;
  email: string;
  role: Role;
  // Pruebas opened to this member after go-live, beyond what the role gives (ADR-084).
  testCopyAccess: boolean;
  // The member's allowed points as branch-point codes; empty means all of them.
  issuePoints: string[];
};
export type InvitationRow = {
  id: string;
  email: string;
  role: Role;
  issuePoints: string[];
  expiresAt: Date;
};

// The real organization of the actor's tenant, which the actor also belongs to
// through the mirrored membership; members and invitations live there.
export const realTenantOf = (ctx: ActorContext, db: Database): Promise<string> =>
  db.withTenant({ tenantId: ctx.tenantId }, async ({ db: tx }) => {
    const [tenant] = await tx
      .select({ id: schema.tenants.id, twinOf: schema.tenants.twinOf })
      .from(schema.tenants);
    return tenant?.twinOf ?? tenant!.id;
  });

// The users page (FR-USR-1).
export async function listMembers(
  ctx: ActorContext,
  db: Database,
): Promise<{ members: MemberRow[]; invitations: InvitationRow[] }> {
  requirePermission(ctx, 'users.read');
  const realTenantId = await realTenantOf(ctx, db);
  return db.withTenant({ tenantId: realTenantId }, async ({ db: tx }) => {
    const { memberships, users, invitations, issuePointAccess } = schema;
    const rows = await tx
      .select({
        userId: memberships.userId,
        name: users.name,
        email: users.email,
        role: memberships.role,
        testCopyAccess: memberships.testCopyAccess,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.active, true))
      .orderBy(users.name);
    const access = await tx
      .select({
        userId: issuePointAccess.userId,
        code: sql<string>`${schema.branches.code} || '-' || ${schema.issuePoints.code}`,
      })
      .from(issuePointAccess)
      .innerJoin(schema.issuePoints, eq(schema.issuePoints.id, issuePointAccess.issuePointId))
      .innerJoin(schema.branches, eq(schema.branches.id, schema.issuePoints.branchId))
      .where(eq(issuePointAccess.active, true));
    const members = rows.map((row) => ({
      ...row,
      issuePoints: access.filter((entry) => entry.userId === row.userId).map((entry) => entry.code),
    }));
    const pending = await tx
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        issuePoints: invitations.issuePoints,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .where(
        sql`${invitations.acceptedAt} IS NULL AND ${invitations.revokedAt} IS NULL AND ${invitations.expiresAt} > ${ctx.clock.now()}`,
      )
      .orderBy(invitations.createdAt);
    return { members, invitations: pending };
  });
}

export type CompanyUsage = {
  USERS: number;
  MAX_BRANCHES: number;
  MAX_ISSUE_POINTS_PER_BRANCH: number;
};

// What the company uses of each limit, for the plan and users pages (FR-PLAN-4).
// Seats count pending invitations, as inviting does.
export async function companyUsage(ctx: ActorContext, db: Database): Promise<CompanyUsage> {
  if (!ctx.permissions.includes('billing.read')) requirePermission(ctx, 'users.read');
  const realTenantId = await realTenantOf(ctx, db);
  return db.withTenant({ tenantId: realTenantId }, async ({ db: tx }) => {
    const { branches, issuePoints } = schema;
    const [branchCount] = await tx
      .select({ n: count() })
      .from(branches)
      .where(eq(branches.active, true));
    const perBranch = await tx
      .select({ n: count() })
      .from(issuePoints)
      .where(eq(issuePoints.active, true))
      .groupBy(issuePoints.branchId);
    return {
      USERS: await seatsUsed(tx, realTenantId, ctx.clock.now()),
      MAX_BRANCHES: branchCount!.n,
      MAX_ISSUE_POINTS_PER_BRANCH: Math.max(0, ...perBranch.map((row) => row.n)),
    };
  });
}

const pointCode = z.object({
  branchCode: z.string().regex(/^[0-9]{3}$/),
  pointCode: z.string().regex(/^[0-9]{3}$/),
});

// `points` limits the new member from the start (FR-ROLE-2); empty means all of them.
export const inviteInput = z.object({
  email,
  role: assignableRole,
  locale: z.enum(['es', 'en']),
  points: z.array(pointCode).max(500).default([]),
});

export type InviteDeps = { jobs: Jobs; appUrl: string; rateLimiter: RateLimiter };

// FR-USR-1. A fresh invitation replaces an open one for the same email. The email is
// enqueued in the same transaction (CLAUDE.md rule 10).
export async function inviteMember(
  ctx: ActorContext,
  db: Database,
  raw: z.input<typeof inviteInput>,
  deps: InviteDeps,
): Promise<void> {
  requirePermission(ctx, 'users.manage');
  const input = inviteInput.parse(raw);
  await deps.rateLimiter.consume('invitation:tenant', ctx.tenantId);
  const token = randomBytes(32).toString('base64url');
  const now = ctx.clock.now();

  await db.withSystem('invite a member to an organization and its twin', async (tx) => {
    const pair = await pairOf(tx.db, ctx.tenantId);
    const { invitations, memberships, users } = schema;
    const [existing] = await tx.db
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          eq(memberships.tenantId, pair.realTenantId),
          eq(users.email, input.email),
          eq(memberships.active, true),
        ),
      );
    if (existing) throw new DomainError('ALREADY_MEMBER', 'This person is already a member');

    await tx.db
      .update(invitations)
      .set({ revokedAt: now })
      .where(
        sql`${invitations.tenantId} = ${pair.realTenantId} AND ${invitations.email} = ${input.email} AND ${invitations.acceptedAt} IS NULL AND ${invitations.revokedAt} IS NULL`,
      );
    // After revoking this email's old invitation, so re-sending doesn't take a seat.
    requireWithinLimit(ctx.entitlements, 'USERS', await seatsUsed(tx.db, pair.realTenantId, now));
    const wanted = [
      ...new Set(input.points.map((point) => `${point.branchCode}-${point.pointCode}`)),
    ];
    // Real company's points, since the twin is mirrored by code on accepting.
    const known = await tx.db
      .select({ code: sql<string>`${schema.branches.code} || '-' || ${schema.issuePoints.code}` })
      .from(schema.issuePoints)
      .innerJoin(schema.branches, eq(schema.branches.id, schema.issuePoints.branchId))
      .where(eq(schema.issuePoints.tenantId, pair.realTenantId));
    if (wanted.some((code) => !known.some((point) => point.code === code)))
      throw new DomainError('UNKNOWN_ISSUE_POINT', 'An issue point does not exist');
    await tx.db.insert(invitations).values({
      tenantId: pair.realTenantId,
      email: input.email,
      role: input.role,
      issuePoints: wanted.sort(),
      tokenHash: hashToken(token),
      invitedBy: ctx.userId!,
      expiresAt: new Date(now.getTime() + INVITATION_DAYS * 86_400_000),
    });
    await deps.jobs.enqueue(tx, 'email.send', {
      tenantId: pair.realTenantId,
      to: input.email,
      locale: input.locale,
      template: 'invitation',
      params: {
        url: `${deps.appUrl}/${input.locale}/invite?token=${token}`,
        organization: pair.name,
      },
    });
    await recordAudit(tx.db, {
      tenantId: pair.realTenantId,
      ...auditActor(ctx),
      action: 'member.invited',
      details: { email: input.email, role: input.role, points: wanted },
    });
  });
}

export async function revokeInvitation(
  ctx: ActorContext,
  db: Database,
  invitationId: string,
): Promise<void> {
  requirePermission(ctx, 'users.manage');
  await db.withSystem('revoke an invitation', async ({ db: tx }) => {
    const pair = await pairOf(tx, ctx.tenantId);
    const { invitations } = schema;
    const revoked = await tx
      .update(invitations)
      .set({ revokedAt: ctx.clock.now() })
      .where(and(eq(invitations.id, invitationId), eq(invitations.tenantId, pair.realTenantId)))
      .returning({ email: invitations.email });
    if (revoked[0]) {
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'member.invitation_revoked',
        details: { email: revoked[0].email },
      });
    }
  });
}

export async function changeRole(
  ctx: ActorContext,
  db: Database,
  raw: { userId: string; role: string },
): Promise<void> {
  requirePermission(ctx, 'users.manage');
  const role = assignableRole.parse(raw.role);
  await db.withSystem(
    'change a member role in an organization and its twin',
    async ({ db: tx }) => {
      const pair = await pairOf(tx, ctx.tenantId);
      guardTarget(ctx, await targetMembership(tx, pair.realTenantId, raw.userId), raw.userId);
      await writeMembership(tx, pair, raw.userId, { role, active: true });
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'member.role_changed',
        subjectUserId: raw.userId,
        details: { role },
      });
    },
  );
}

// ADR-084: an owner or admin opens Pruebas to a member whose role doesn't have it, as for
// training someone new, or closes it again. In the company and its twin together.
export const testCopyAccessInput = z.object({ userId: z.uuid(), allowed: z.boolean() });

export async function setTestCopyAccess(
  ctx: ActorContext,
  db: Database,
  raw: z.input<typeof testCopyAccessInput>,
): Promise<void> {
  requirePermission(ctx, 'users.manage');
  const input = testCopyAccessInput.parse(raw);
  await db.withSystem(
    'open or close Pruebas to a member, in an organization and its twin',
    async ({ db: tx }) => {
      const pair = await pairOf(tx, ctx.tenantId);
      guardTarget(ctx, await targetMembership(tx, pair.realTenantId, input.userId), input.userId);
      const { memberships } = schema;
      for (const tenantId of [pair.realTenantId, pair.twinTenantId]) {
        if (!tenantId) continue;
        await tx
          .update(memberships)
          .set({ testCopyAccess: input.allowed, updatedAt: sql`now()` })
          .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, input.userId)));
      }
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'member.test_copy_access_changed',
        subjectUserId: input.userId,
        details: { allowed: input.allowed },
      });
    },
  );
}

// ADR-044: the owner hands the company to another active member, who becomes the owner of it and
// its test copy; the old owner stays as an admin. Their email, typed, confirms who it goes to.
export async function transferOwnership(
  ctx: ActorContext,
  db: Database,
  raw: { userId: string; confirmation: string },
): Promise<void> {
  requirePermission(ctx, 'organization.transfer_ownership');
  const userId = z.uuid().parse(raw.userId);
  await db.withSystem(
    'transfer the ownership of an organization and its twin',
    async ({ db: tx }) => {
      const pair = await pairOf(tx, ctx.tenantId);
      const target = await targetMembership(tx, pair.realTenantId, userId);
      guardTarget(ctx, target, userId);
      const [user] = await tx
        .select({ email: schema.users.email })
        .from(schema.users)
        .where(eq(schema.users.id, userId));
      if (raw.confirmation.trim().toLowerCase() !== user!.email.toLowerCase())
        throw new DomainError('CONFIRMATION_MISMATCH', 'Type the new owner’s email to confirm');
      await writeMembership(tx, pair, userId, { role: 'OWNER', active: true });
      await writeMembership(tx, pair, ctx.userId!, { role: 'ADMIN', active: true });
      // An owner sees every issue point (FR-ROLE-2).
      await applyIssuePoints(tx, pair, userId, []);
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'member.ownership_transferred',
        subjectUserId: userId,
      });
    },
  );
}

// Soft removal (CLAUDE.md rule 12): the membership stays, inactive.
export async function removeMember(ctx: ActorContext, db: Database, userId: string): Promise<void> {
  requirePermission(ctx, 'users.manage');
  await db.withSystem('remove a member from an organization and its twin', async ({ db: tx }) => {
    const pair = await pairOf(tx, ctx.tenantId);
    guardTarget(ctx, await targetMembership(tx, pair.realTenantId, userId), userId);
    await writeMembership(tx, pair, userId, { active: false });
    await recordAudit(tx, {
      tenantId: pair.realTenantId,
      ...auditActor(ctx),
      action: 'member.removed',
      subjectUserId: userId,
    });
  });
}

export type IssuePointOption = { branchCode: string; pointCode: string; branchName: string };

export async function listIssuePoints(
  ctx: ActorContext,
  db: Database,
): Promise<IssuePointOption[]> {
  requirePermission(ctx, 'users.read');
  return db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
    tx
      .select({
        branchCode: schema.branches.code,
        pointCode: schema.issuePoints.code,
        branchName: schema.branches.name,
      })
      .from(schema.issuePoints)
      .innerJoin(schema.branches, eq(schema.branches.id, schema.issuePoints.branchId))
      .where(eq(schema.issuePoints.active, true))
      .orderBy(schema.branches.code, schema.issuePoints.code),
  );
}

// Sets who may use which issue points in the real company and its twin, by code since the twin's
// points have their own ids. Empty removes the restriction.
async function applyIssuePoints(
  tx: Tx['db'],
  pair: Pair,
  userId: string,
  codes: string[],
): Promise<string[]> {
  const { issuePointAccess, issuePoints, branches } = schema;
  const wanted = new Set(codes);
  for (const tenantId of [pair.realTenantId, pair.twinTenantId]) {
    if (!tenantId) continue;
    const available = await tx
      .select({
        id: issuePoints.id,
        code: sql<string>`${branches.code} || '-' || ${issuePoints.code}`,
      })
      .from(issuePoints)
      .innerJoin(branches, eq(branches.id, issuePoints.branchId))
      .where(eq(issuePoints.tenantId, tenantId));
    if (
      tenantId === pair.realTenantId &&
      [...wanted].some((code) => !available.some((point) => point.code === code))
    ) {
      throw new DomainError('UNKNOWN_ISSUE_POINT', 'An issue point does not exist');
    }
    await tx
      .update(issuePointAccess)
      .set({ active: false })
      .where(and(eq(issuePointAccess.tenantId, tenantId), eq(issuePointAccess.userId, userId)));
    for (const point of available.filter((candidate) => wanted.has(candidate.code))) {
      await tx
        .insert(issuePointAccess)
        .values({ tenantId, userId, issuePointId: point.id, active: true })
        .onConflictDoUpdate({
          target: [
            issuePointAccess.tenantId,
            issuePointAccess.userId,
            issuePointAccess.issuePointId,
          ],
          set: { active: true },
        });
    }
  }
  return [...wanted].sort();
}

// FR-ROLE-2. An empty list removes the restriction. Mirrored in the twin by codes,
// since its issue points have their own ids.
export async function setIssuePointAccess(
  ctx: ActorContext,
  db: Database,
  raw: { userId: string; points: z.input<typeof pointCode>[] },
): Promise<void> {
  requirePermission(ctx, 'users.manage');
  const points = z.array(pointCode).max(500).parse(raw.points);
  await db.withSystem(
    'restrict a member to issue points in an organization and its twin',
    async ({ db: tx }) => {
      const pair = await pairOf(tx, ctx.tenantId);
      guardTarget(ctx, await targetMembership(tx, pair.realTenantId, raw.userId), raw.userId);
      const wanted = await applyIssuePoints(
        tx,
        pair,
        raw.userId,
        points.map((point) => `${point.branchCode}-${point.pointCode}`),
      );
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'member.issue_points_changed',
        subjectUserId: raw.userId,
        details: { points: wanted },
      });
    },
  );
}

export type InvitationView = {
  email: string;
  role: Role;
  organization: string;
  state: 'pending' | 'accepted' | 'revoked' | 'expired';
  // Whether to offer sign-in or a set-password form.
  hasAccount: boolean;
};

// GET: shows the invitation without using it up (Appendix B, lesson 5). The token is
// all a visitor has, so the lookup crosses tenants in system context.
export async function getInvitation(
  db: Database,
  token: string,
  clock: Clock,
): Promise<InvitationView | null> {
  return db.withSystem('look up an invitation by its token', async ({ db: tx }) => {
    const { invitations } = schema;
    const [row] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, hashToken(token)));
    if (!row) return null;
    const pair = await pairOf(tx, row.tenantId);
    const state = row.acceptedAt
      ? 'accepted'
      : row.revokedAt
        ? 'revoked'
        : row.expiresAt <= clock.now()
          ? 'expired'
          : 'pending';
    const [account] = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, row.email));
    return {
      email: row.email,
      role: row.role,
      organization: pair.name,
      state,
      hasAccount: Boolean(account),
    };
  });
}

// POST: the signed-in user, whose email must be the invited one, joins the
// organization and its twin. Returns the organization to open.
export async function acceptInvitation(
  db: Database,
  input: { token: string; userId: string; userEmail: string },
  clock: Clock,
): Promise<{ realTenantId: string; twinTenantId: string | null }> {
  return db.withSystem('accept an invitation', async ({ db: tx }) => {
    const { invitations } = schema;
    const [row] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, hashToken(input.token)))
      .for('update');
    const now = clock.now();
    if (!row || row.acceptedAt || row.revokedAt || row.expiresAt <= now) {
      throw new DomainError('INVITATION_INVALID', 'This invitation is no longer valid');
    }
    if (row.email !== input.userEmail.toLowerCase()) {
      throw new DomainError('INVITATION_OTHER_EMAIL', 'This invitation is for another email');
    }
    const pair = await pairOf(tx, row.tenantId);
    // The limit may have dropped since the invitation was sent.
    requireWithinLimit(
      await loadEntitlements(tx, pair.realTenantId, now),
      'USERS',
      await seatsUsed(tx, pair.realTenantId, null),
    );
    await writeMembership(tx, pair, input.userId, { role: row.role, active: true });
    await applyIssuePoints(tx, pair, input.userId, row.issuePoints);
    await tx.update(invitations).set({ acceptedAt: now }).where(eq(invitations.id, row.id));
    await recordAudit(tx, {
      tenantId: pair.realTenantId,
      actorUserId: input.userId,
      action: 'member.joined',
      details: { role: row.role },
    });
    return { realTenantId: pair.realTenantId, twinTenantId: pair.twinTenantId };
  });
}

// FR-USR-3: the organization can require TOTP of every member, in it and its twin.
export async function setTwoFactorRequirement(
  ctx: ActorContext,
  db: Database,
  required: boolean,
): Promise<void> {
  requirePermission(ctx, 'organization.manage');
  await db.withSystem(
    'set the two-factor requirement of an organization and its twin',
    async ({ db: tx }) => {
      const pair = await pairOf(tx, ctx.tenantId);
      for (const tenantId of [pair.realTenantId, pair.twinTenantId]) {
        if (tenantId)
          await tx
            .update(schema.tenants)
            .set({ requireTwoFactor: required })
            .where(eq(schema.tenants.id, tenantId));
      }
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'organization.two_factor_requirement_changed',
        details: { required },
      });
    },
  );
}

// FR-ONB-5: one-way, Owner only. The real organization can issue from now on; the
// twin stays for testing. Agreements (when enabled) and starting sequentials join
// this step in 7b and Milestone 3.
export async function goLive(
  ctx: ActorContext,
  db: Database,
  options: {
    requireAgreements: boolean;
    // FR-ONB-5: the next numbers, when the company comes from another provider.
    startingSequentials?: z.input<typeof startingSequentialInput>[];
    // FR-ONB-5: the twin's products, clients, providers and templates, once (never transactions).
    copyMasterData?: boolean;
  } = { requireAgreements: false },
): Promise<{ realTenantId: string; copied: MasterData | null }> {
  requirePermission(ctx, 'organization.go_live');
  return db.withSystem('take an organization live', async (handle) => {
    const { db: tx } = handle;
    const pair = await pairOf(tx, ctx.tenantId);
    // FR-ONB-5: with agreements enabled, the company must have accepted every current text.
    if (options.requireAgreements && !(await agreementsAccepted(tx, pair.realTenantId))) {
      throw new DomainError('AGREEMENTS_PENDING', 'The legal texts must be accepted first');
    }
    const now = ctx.clock.now();
    const updated = await tx
      .update(schema.tenants)
      .set({ liveAt: now })
      .where(sql`${schema.tenants.id} = ${pair.realTenantId} AND ${schema.tenants.liveAt} IS NULL`)
      .returning({ id: schema.tenants.id });
    if (!updated[0]) throw new DomainError('ALREADY_LIVE', 'This organization is already live');
    // The copy is in the same transaction: a go-live that fails copies nothing.
    const copied =
      options.copyMasterData && pair.twinTenantId
        ? await copyMasterData(handle, {
            fromTenantId: pair.twinTenantId,
            toTenantId: pair.realTenantId,
          })
        : null;
    await recordAudit(tx, {
      tenantId: pair.realTenantId,
      ...auditActor(ctx),
      action: 'organization.went_live',
      // How many of each kind the copy added, when it was asked for.
      details: copied ? { ...copied } : {},
    });
    const started = await setStartingSequentials(
      tx,
      pair.realTenantId,
      options.startingSequentials ?? [],
    );
    if (started.length > 0)
      await recordAudit(tx, {
        tenantId: pair.realTenantId,
        ...auditActor(ctx),
        action: 'sequence.starting_set',
        details: { sequences: started },
      });
    return { realTenantId: pair.realTenantId, copied };
  });
}

// What copying the twin's master data at go-live would bring: its active rows (FR-ONB-5).
export async function masterDataToCopy(ctx: ActorContext, db: Database): Promise<MasterData> {
  requirePermission(ctx, 'organization.go_live');
  return db.withSystem('count the master data a go-live could copy from the twin', async (tx) => {
    const pair = await pairOf(tx.db, ctx.tenantId);
    return pair.twinTenantId
      ? countMasterData(tx, pair.twinTenantId)
      : { products: 0, clients: 0, providers: 0, templates: 0 };
  });
}

export type BillingContact = { email: string; locale: 'es' | 'en' };

// Who hears about the company's billing: its active owners and admins, the roles that pay
// (billing.manage). In the caller's system-context transaction, so it names the company.
export async function billingContacts(
  tx: Tx['db'],
  realTenantId: string,
): Promise<BillingContact[]> {
  const { memberships, users } = schema;
  const rows = await tx
    .select({ email: users.email, locale: users.locale })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.tenantId, realTenantId),
        eq(memberships.active, true),
        inArray(memberships.role, ['OWNER', 'ADMIN']),
      ),
    )
    .orderBy(users.email);
  return rows.map((row) => ({ email: row.email, locale: row.locale === 'en' ? 'en' : 'es' }));
}
