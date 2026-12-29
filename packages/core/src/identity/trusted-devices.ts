import { and, eq, gt, like, schema, type IdentityDb } from '@comprobify/db';
import { PLATFORM_TRUSTED_DEVICE_SECONDS } from './session-activity';

// Better Auth keeps each remembered device as a verification row named `trust-device-…` with the
// user's id as its value; the cookie alone is worth nothing without it (ADR-045). Signing out
// everywhere, a password reset, turning the code off and the super admin's sign-in remove them.
export async function forgetTrustedDevices(db: IdentityDb, userId: string): Promise<void> {
  const { verifications } = schema;
  await db
    .delete(verifications)
    .where(and(like(verifications.identifier, 'trust-device-%'), eq(verifications.value, userId)));
}

// ADR-081: when the super admin last entered a code with "remember" ticked, kept as one more
// `trust-device-` row, so everything that forgets its devices forgets this too. Better Auth only
// reads rows its signed cookie names, so this one opens nothing by itself.
const platformMark = (userId: string) => `trust-device-platform-${userId}`;

export async function rememberPlatformCode(db: IdentityDb, userId: string, now: Date) {
  const { verifications } = schema;
  await db.transaction(async (tx) => {
    await tx.delete(verifications).where(eq(verifications.identifier, platformMark(userId)));
    await tx.insert(verifications).values({
      identifier: platformMark(userId),
      value: userId,
      expiresAt: new Date(now.getTime() + PLATFORM_TRUSTED_DEVICE_SECONDS * 1000),
    });
  });
}

// Before the super admin's sign-in: its remembered devices stand only within a day of that code.
export async function expirePlatformDevices(db: IdentityDb, userId: string, now: Date) {
  const { verifications } = schema;
  const [mark] = await db
    .select({ id: verifications.id })
    .from(verifications)
    .where(
      and(
        eq(verifications.identifier, platformMark(userId)),
        eq(verifications.value, userId),
        gt(verifications.expiresAt, now),
      ),
    );
  if (!mark) await forgetTrustedDevices(db, userId);
}
