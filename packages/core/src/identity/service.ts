import { and, eq, gte, ilike, lt, schema, type IdentityDb } from '@comprobify/db';
import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { emailLocale } from '../email';
import { DomainError, type Clock } from '../kernel';
import type { Auth } from './auth';
import type { RateLimiter } from './rate-limit';
import {
  DEFAULT_IDLE_TIMEOUT_MINUTES,
  isIdle,
  PLATFORM_TRUSTED_DEVICE_SECONDS,
  TRUSTED_DEVICE_SECONDS,
} from './session-activity';
import {
  expirePlatformDevices,
  forgetTrustedDevices,
  rememberPlatformCode,
} from './trusted-devices';
import { claimTotpCode } from './totp-replay';

const email = z
  .email()
  .max(254)
  .transform((value) => value.trim().toLowerCase());
const password = z.string().min(10).max(128);
const token = z.string().min(1).max(512);

export const signUpInput = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  password,
  locale: emailLocale,
});
export const signInInput = z.object({ email, password: z.string().min(1).max(128) });
// The name a person goes by, theirs to change at any time (FR-USR-1).
export const changeNameInput = signUpInput.pick({ name: true });
export const emailInput = z.object({ email });
export const resetPasswordInput = z.object({ token, password });
export const changePasswordInput = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});
export const verifyEmailInput = z.object({ token });

// Where the request came from. Headers carry the session cookie for Better Auth.
// ip is null when no proxy reported one, as in local development; per-IP limits
// then don't apply, and per-email limits still do.
export type RequestMeta = { ip: string | null; headers: Headers };

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  locale: 'es' | 'en';
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
};

export type SessionState =
  | {
      status: 'active';
      user: SessionUser;
      sessionId: string;
      expiresAt: Date;
      // Set by the organization switcher; null until one is chosen (ADR-010).
      activeTenantId: string | null;
      // The company chosen while authorising an assistant (ADR-074).
      oauthTenantId: string | null;
    }
  | { status: 'idle' }
  | { status: 'none' };

// Better Auth's codes, mapped to stable ones (NFR-ARCH-6). Unknown errors pass through.
const CODES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'INVALID_CREDENTIALS',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  USER_ALREADY_EXISTS: 'EMAIL_TAKEN',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'EMAIL_TAKEN',
  PASSWORD_TOO_SHORT: 'WEAK_PASSWORD',
  PASSWORD_TOO_LONG: 'WEAK_PASSWORD',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'INVALID_TOKEN',
  INVALID_PASSWORD: 'INVALID_CREDENTIALS',
  INVALID_CODE: 'INVALID_CODE',
  INVALID_BACKUP_CODE: 'INVALID_CODE',
  INVALID_TWO_FACTOR_COOKIE: 'TWO_FACTOR_EXPIRED',
  ACCOUNT_TEMPORARILY_LOCKED: 'TWO_FACTOR_LOCKED',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'TWO_FACTOR_LOCKED',
};

async function mapAuthErrors<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const code = error instanceof APIError ? CODES[String(error.body?.code)] : undefined;
    if (code) throw new DomainError(code, error instanceof Error ? error.message : code);
    throw error;
  }
}

// The address a verification token names. Read only to refuse a spent link: Better Auth still
// checks the signature, so a forged token gets nothing from this.
function emailInToken(value: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(value.split('.')[1] ?? '', 'base64url').toString()) as {
      email?: unknown;
    };
    return typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
  } catch {
    return null;
  }
}

// How often a still-active session's last_activity_at is written.
const ACTIVITY_WRITE_INTERVAL_MS = 60_000;

export type IdentityOptions = {
  auth: Auth;
  db: IdentityDb;
  rateLimiter: RateLimiter;
  clock: Clock;
  // The idle timeout of the company a session works in (FR-USR-2); the default without it.
  idleMinutesFor?: (tenantId: string | null) => Promise<number>;
  // False while the operator keeps the system to itself (ADR-059). Invitations don't come here.
  signUpOpen?: boolean;
};

export function createIdentity({
  auth,
  db,
  rateLimiter,
  clock,
  idleMinutesFor,
  signUpOpen = true,
}: IdentityOptions) {
  const { sessions } = schema;
  const idleOf = (session: { activeTenantId?: unknown }) =>
    idleMinutesFor
      ? idleMinutesFor(typeof session.activeTenantId === 'string' ? session.activeTenantId : null)
      : Promise.resolve(DEFAULT_IDLE_TIMEOUT_MINUTES);

  return {
    async signUp(raw: z.input<typeof signUpInput>, meta: RequestMeta): Promise<void> {
      if (!signUpOpen) throw new DomainError('SIGN_UP_CLOSED', 'Sign-up is closed');
      const input = signUpInput.parse(raw);
      if (meta.ip) await rateLimiter.consume('sign-up:ip', meta.ip);
      await mapAuthErrors(() => auth.api.signUpEmail({ body: input, headers: meta.headers }));
    },

    // Only failures count, so a user signing in often is never locked out. With 2FA on,
    // no session exists yet: the code page finishes the sign-in (FR-USR-3).
    // `rememberDays`: how long the code page may offer to remember this device (ADR-081).
    async signIn(
      raw: z.input<typeof signInInput>,
      meta: RequestMeta,
    ): Promise<{ twoFactorRequired: boolean; rememberDays: number }> {
      const input = signInInput.parse(raw);
      await rateLimiter.check('sign-in:email', input.email);
      if (meta.ip) await rateLimiter.check('sign-in:ip', meta.ip);
      const [account] = await db
        .select({ id: schema.users.id, isSuperAdmin: schema.users.isSuperAdmin })
        .from(schema.users)
        .where(eq(schema.users.email, input.email));
      // The platform account sees every company: a day from its last code at most (ADR-081).
      if (account?.isSuperAdmin) await expirePlatformDevices(db, account.id, clock.now());
      try {
        const result = await mapAuthErrors(() =>
          auth.api.signInEmail({ body: input, headers: meta.headers }),
        );
        return {
          twoFactorRequired: 'twoFactorRedirect' in result && result.twoFactorRedirect === true,
          rememberDays:
            (account?.isSuperAdmin ? PLATFORM_TRUSTED_DEVICE_SECONDS : TRUSTED_DEVICE_SECONDS) /
            (24 * 60 * 60),
        };
      } catch (error) {
        await rateLimiter.hit('sign-in:email', input.email);
        if (meta.ip) await rateLimiter.hit('sign-in:ip', meta.ip);
        throw error;
      }
    },

    async signOut(meta: RequestMeta): Promise<void> {
      await auth.api.signOut({ headers: meta.headers });
    },

    // FR-USR-2: every session of this user, on every device.
    async signOutEverywhere(meta: RequestMeta): Promise<void> {
      const found = await auth.api.getSession({ headers: meta.headers });
      if (found) await forgetTrustedDevices(db, found.user.id);
      await auth.api.revokeSessions({ headers: meta.headers });
      await auth.api.signOut({ headers: meta.headers });
    },

    // Called by our POST only; the emailed link's GET never consumes (FR-ONB-1).
    async verifyEmail(raw: z.input<typeof verifyEmailInput>, meta: RequestMeta): Promise<void> {
      const { token } = verifyEmailInput.parse(raw);
      if (meta.ip) await rateLimiter.consume('verification:ip', meta.ip);
      // Better Auth's token is a signed value, not a stored one, so it stays valid after use
      // and would sign the person in again. Once the account is verified the link is spent.
      const address = emailInToken(token);
      if (address) {
        const [user] = await db
          .select({ verified: schema.users.emailVerified })
          .from(schema.users)
          .where(eq(schema.users.email, address));
        if (user?.verified) throw new DomainError('INVALID_TOKEN', 'This link was already used');
      }
      await mapAuthErrors(() => auth.api.verifyEmail({ query: { token }, headers: meta.headers }));
    },

    // Read-only, for the page that shows the form: a link already used or past its hour says so
    // up front. The POST still decides; this never consumes (Appendix B, lesson 5).
    async resetLinkValid(raw: string): Promise<boolean> {
      const { token: value } = resetPasswordInput.pick({ token: true }).parse({ token: raw });
      const [row] = await db
        .select({ id: schema.verifications.id })
        .from(schema.verifications)
        .where(
          and(
            eq(schema.verifications.identifier, `reset-password:${value}`),
            gte(schema.verifications.expiresAt, clock.now()),
          ),
        );
      return Boolean(row);
    },

    async resendVerification(raw: z.input<typeof emailInput>, meta: RequestMeta): Promise<void> {
      const input = emailInput.parse(raw);
      await rateLimiter.consume('verification:email', input.email);
      if (meta.ip) await rateLimiter.consume('verification:ip', meta.ip);
      await mapAuthErrors(() =>
        auth.api.sendVerificationEmail({ body: { email: input.email }, headers: meta.headers }),
      );
    },

    // Same answer whether or not the account exists.
    async requestPasswordReset(raw: z.input<typeof emailInput>, meta: RequestMeta): Promise<void> {
      const input = emailInput.parse(raw);
      await rateLimiter.consume('password-reset:email', input.email);
      if (meta.ip) await rateLimiter.consume('password-reset:ip', meta.ip);
      // A new link replaces the ones not used yet: only the latest email works. Done for an
      // unknown address too, so the answer stays the same whether or not it has an account.
      const [account] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, input.email));
      if (account)
        await db
          .delete(schema.verifications)
          .where(
            and(
              eq(schema.verifications.value, account.id),
              ilike(schema.verifications.identifier, 'reset-password:%'),
            ),
          );
      await mapAuthErrors(() =>
        auth.api.requestPasswordReset({ body: { email: input.email }, headers: meta.headers }),
      );
    },

    async resetPassword(raw: z.input<typeof resetPasswordInput>, meta: RequestMeta): Promise<void> {
      const input = resetPasswordInput.parse(raw);
      if (meta.ip) await rateLimiter.consume('password-reset:ip', meta.ip);
      await mapAuthErrors(() =>
        auth.api.resetPassword({
          body: { token: input.token, newPassword: input.password },
          headers: meta.headers,
        }),
      );
    },

    // The second step of a sign-in: a TOTP code or one of the backup codes.
    // `rememberDevice` lets this browser skip the code for 30 days (ADR-045), a day for the
    // super admin (ADR-081).
    async verifyTwoFactor(
      raw: { code: string; backup: boolean; rememberDevice?: boolean },
      meta: RequestMeta,
    ): Promise<void> {
      const code = z.string().trim().min(6).max(64).parse(raw.code);
      const trustDevice = raw.rememberDevice === true;
      const result = await mapAuthErrors(() =>
        raw.backup
          ? auth.api.verifyBackupCode({ body: { code, trustDevice }, headers: meta.headers })
          : auth.api.verifyTOTP({ body: { code, trustDevice }, headers: meta.headers }),
      );
      const userId = (result as { user?: { id?: unknown } }).user?.id;
      // NIST SP 800-63B §5.1.4.2: Better Auth has just accepted the code and opened a session; a
      // code already used in its window takes both back, with any device it remembered.
      if (!raw.backup && typeof userId === 'string') {
        if (!(await claimTotpCode(db, userId, code, clock.now()))) {
          const token = (result as { token?: unknown }).token;
          if (typeof token === 'string')
            await db.delete(schema.sessions).where(eq(schema.sessions.token, token));
          if (trustDevice) await forgetTrustedDevices(db, userId);
          throw new DomainError('CODE_ALREADY_USED', 'This code was already used');
        }
      }
      // The super admin's day starts at this code; its sign-in checks it (ADR-081).
      if (trustDevice && typeof userId === 'string') {
        const [account] = await db
          .select({ isSuperAdmin: schema.users.isSuperAdmin })
          .from(schema.users)
          .where(eq(schema.users.id, userId));
        if (account?.isSuperAdmin) await rememberPlatformCode(db, userId, clock.now());
      }
    },

    // Step one of setup: the password confirms it is the user; nothing is on until
    // a code from the app is confirmed (FR-USR-3).
    async startTwoFactorSetup(
      raw: { password: string },
      meta: RequestMeta,
    ): Promise<{ totpUri: string; backupCodes: string[] }> {
      const password = z.string().min(1).max(128).parse(raw.password);
      const result = await mapAuthErrors(() =>
        auth.api.enableTwoFactor({ body: { password }, headers: meta.headers }),
      );
      // TOTP is the only method we configure; OTP by email is never enabled.
      if (result.method !== 'totp') throw new Error('Unexpected two-factor method');
      return { totpUri: result.totpURI, backupCodes: result.backupCodes };
    },

    async confirmTwoFactorSetup(raw: { code: string }, meta: RequestMeta): Promise<void> {
      const code = z.string().trim().length(6).parse(raw.code);
      const result = await mapAuthErrors(() =>
        auth.api.verifyTOTP({ body: { code }, headers: meta.headers }),
      );
      // The code used to turn it on can't then sign in a second time.
      const userId = (result as { user?: { id?: unknown } }).user?.id;
      if (typeof userId === 'string') await claimTotpCode(db, userId, code, clock.now());
    },

    // Only the signed-in user's own name: Better Auth takes the user from the session.
    async changeName(raw: z.input<typeof changeNameInput>, meta: RequestMeta): Promise<void> {
      const { name } = changeNameInput.parse(raw);
      await mapAuthErrors(() => auth.api.updateUser({ body: { name }, headers: meta.headers }));
    },

    // FR-USR-1: the signed-in user's own password, the current one first. Every other session
    // and remembered device is signed out; this one stays, with its company.
    async changePassword(
      raw: z.input<typeof changePasswordInput>,
      meta: RequestMeta,
    ): Promise<void> {
      const input = changePasswordInput.parse(raw);
      const found = await auth.api.getSession({ headers: meta.headers });
      if (!found) throw new DomainError('SESSION_EXPIRED', 'Sign in again');
      await rateLimiter.check('password-change:user', found.user.id);
      try {
        await mapAuthErrors(() =>
          auth.api.changePassword({
            body: { currentPassword: input.currentPassword, newPassword: input.newPassword },
            headers: meta.headers,
          }),
        );
      } catch (error) {
        if (error instanceof DomainError && error.code === 'INVALID_CREDENTIALS')
          await rateLimiter.hit('password-change:user', found.user.id);
        throw error;
      }
      await auth.api.revokeOtherSessions({ headers: meta.headers });
      await forgetTrustedDevices(db, found.user.id);
    },

    async disableTwoFactor(raw: { password: string }, meta: RequestMeta): Promise<void> {
      const password = z.string().min(1).max(128).parse(raw.password);
      await mapAuthErrors(() =>
        auth.api.disableTwoFactor({ body: { password }, headers: meta.headers }),
      );
      const found = await auth.api.getSession({ headers: meta.headers });
      if (found) await forgetTrustedDevices(db, found.user.id);
    },

    // Reading the session never extends it. An idle session is deleted here, so
    // it can't come back; the stale cookie then matches nothing.
    async currentSession(headers: Headers, idleMinutes?: number): Promise<SessionState> {
      const found = await auth.api.getSession({ headers });
      if (!found) return { status: 'none' };
      const lastActivityAt = new Date(found.session.lastActivityAt ?? found.session.createdAt);
      if (isIdle(lastActivityAt, idleMinutes ?? (await idleOf(found.session)), clock.now())) {
        await db.delete(sessions).where(eq(sessions.id, found.session.id));
        return { status: 'idle' };
      }
      const { id, name, email, locale, isSuperAdmin, twoFactorEnabled } = found.user;
      return {
        status: 'active',
        sessionId: found.session.id,
        expiresAt: new Date(found.session.expiresAt),
        activeTenantId:
          typeof found.session.activeTenantId === 'string' ? found.session.activeTenantId : null,
        oauthTenantId:
          typeof found.session.oauthTenantId === 'string' ? found.session.oauthTenantId : null,
        user: {
          id,
          name,
          email,
          locale: locale === 'en' ? 'en' : 'es',
          isSuperAdmin: isSuperAdmin === true,
          twoFactorEnabled: twoFactorEnabled === true,
        },
      };
    },

    // Called only from real input in the browser, never from page loads or polling.
    async recordActivity(headers: Headers, idleMinutes?: number): Promise<void> {
      const found = await auth.api.getSession({ headers });
      if (!found) return;
      const now = clock.now();
      const minutes = idleMinutes ?? (await idleOf(found.session));
      const stillLive = new Date(now.getTime() - minutes * 60_000);
      const writtenRecently = new Date(now.getTime() - ACTIVITY_WRITE_INTERVAL_MS);
      await db
        .update(sessions)
        .set({ lastActivityAt: now })
        .where(
          and(
            eq(sessions.id, found.session.id),
            gte(sessions.lastActivityAt, stillLive),
            lt(sessions.lastActivityAt, writtenRecently),
          ),
        );
    },
  };
}

export type Identity = ReturnType<typeof createIdentity>;

export const newUserInput = z.object({
  name: z.string().trim().min(1).max(120),
  email,
  password,
  locale: emailLocale,
});

// For an accepted invitation (FR-USR-1): the emailed link proved the address, so the
// account starts verified and no verification email is sent. Better Auth hashes the
// password and writes the rows, as its own sign-up would.
export async function createVerifiedUser(
  auth: Auth,
  raw: z.input<typeof newUserInput>,
): Promise<{ id: string }> {
  const input = newUserInput.parse(raw);
  const context = await auth.$context;
  if (await context.internalAdapter.findUserByEmail(input.email)) {
    throw new DomainError('EMAIL_TAKEN', 'An account with this email already exists');
  }
  // The same provisioning method as Better Auth's own email-and-password sign-up.
  const user = await context.internalAdapter.createUser(
    { email: input.email, name: input.name, emailVerified: true, locale: input.locale },
    { method: 'email-password' },
  );
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: 'credential',
    accountId: user.id,
    password: await context.password.hash(input.password),
  });
  return { id: user.id };
}

// Called by tenancy after it checked the membership; the session belongs to identity.
export async function setActiveTenant(
  db: IdentityDb,
  input: { sessionId: string; userId: string; tenantId: string },
): Promise<void> {
  const { sessions } = schema;
  await db
    .update(sessions)
    .set({ activeTenantId: input.tenantId })
    .where(and(eq(sessions.id, input.sessionId), eq(sessions.userId, input.userId)));
}

// Called by assistants after it checked the membership and the plan: the company the OAuth flow
// under way is for (ADR-074). The active company is left as it is.
export async function setOAuthTenant(
  db: IdentityDb,
  input: { sessionId: string; userId: string; tenantId: string },
): Promise<void> {
  const { sessions } = schema;
  await db
    .update(sessions)
    .set({ oauthTenantId: input.tenantId })
    .where(and(eq(sessions.id, input.sessionId), eq(sessions.userId, input.userId)));
}

// Daily, from the identity.prune job: expired sessions and tokens, old rate-limit hits.
export async function pruneIdentityTables(
  db: IdentityDb,
  rateLimiter: RateLimiter,
  now: Date,
): Promise<{ rateLimitHits: number; sessions: number; verifications: number; oauth: number }> {
  const { sessions, verifications, oauthAccessTokens, oauthRefreshTokens, oauthClientAssertions } =
    schema;
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const expiredSessions = await db
    .delete(sessions)
    .where(lt(sessions.expiresAt, dayAgo))
    .returning({ id: sessions.id });
  const expiredTokens = await db
    .delete(verifications)
    .where(lt(verifications.expiresAt, dayAgo))
    .returning({ id: verifications.id });
  // Assistants' tokens past their end (ADR-074); a rotated refresh token is kept until then, so
  // a replay of it is still recognised. Access tokens first: they point at their refresh token.
  const oauth = [
    ...(await db
      .delete(oauthAccessTokens)
      .where(lt(oauthAccessTokens.expiresAt, dayAgo))
      .returning({ id: oauthAccessTokens.id })),
    ...(await db
      .delete(oauthRefreshTokens)
      .where(lt(oauthRefreshTokens.expiresAt, dayAgo))
      .returning({ id: oauthRefreshTokens.id })),
    ...(await db
      .delete(oauthClientAssertions)
      .where(lt(oauthClientAssertions.expiresAt, dayAgo))
      .returning({ id: oauthClientAssertions.id })),
  ];
  return {
    rateLimitHits: await rateLimiter.prune(dayAgo),
    sessions: expiredSessions.length,
    verifications: expiredTokens.length,
    oauth: oauth.length,
  };
}
