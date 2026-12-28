import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  createAuth,
  createIdentity,
  createRateLimiter,
  fixedClock,
  pruneIdentityTables,
  type Auth,
  type Identity,
} from '@comprobify/core';
import { eq, inArray, schema, type Database } from '@comprobify/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { appDatabase } from './helpers';

// FR-ONB-1, FR-ONB-7, FR-USR-2, FR-USR-4, ADR-009.
describe('identity', () => {
  const clock = fixedClock(new Date().toISOString());
  const sent: Record<string, string> = {};
  let db: Database;
  let auth: Auth;
  let identity: Identity;

  const meta = (cookie = '') => ({
    ip: `198.51.100.${Math.floor(Math.random() * 250)}-${randomUUID()}`,
    headers: new Headers(cookie ? { cookie } : {}),
  });
  const newEmail = () => `User.${randomUUID()}@Example.com`;
  const password = 'correct horse battery';

  // Better Auth's own sign-in, to get a cookie the way the browser would.
  const cookieFor = async (email: string, pw = password): Promise<string> => {
    const result = await auth.api.signInEmail({
      body: { email, password: pw },
      returnHeaders: true,
    });
    return result.headers.get('set-cookie')?.split(';')[0] ?? '';
  };

  const verifiedUser = async (): Promise<string> => {
    const email = newEmail();
    await identity.signUp({ name: 'Ana', email, password, locale: 'es' }, meta());
    await identity.verifyEmail({ token: sent[`verify:${email.toLowerCase()}`]! }, meta());
    return email.toLowerCase();
  };

  beforeAll(() => {
    db = appDatabase();
    auth = createAuth({
      db: db.identity,
      secret: 'integration-test-secret-integration-test-secret',
      appUrl: 'http://localhost:3000',
      emails: {
        verification: (to, _locale, token) => {
          sent[`verify:${to}`] = token;
          return Promise.resolve();
        },
        passwordReset: (to, _locale, token) => {
          sent[`reset:${to}`] = token;
          return Promise.resolve();
        },
      },
    });
    identity = createIdentity({
      auth,
      db: db.identity,
      rateLimiter: createRateLimiter(db.identity, () => clock.now()),
      clock,
    });
  });

  beforeEach(() => clock.set(new Date().toISOString()));

  afterAll(() => db.close());

  it('signs up with a lower-cased email, a uuidv7 id and the locale', async () => {
    const email = newEmail();
    await identity.signUp({ name: 'Ana', email, password, locale: 'en' }, meta());
    const [user] = await db.identity
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.toLowerCase()));
    expect(user).toMatchObject({
      email: email.toLowerCase(),
      locale: 'en',
      emailVerified: false,
      isSuperAdmin: false,
    });
    expect(user?.id[14]).toBe('7');
  });

  it('refuses sign-in until the email is verified, then allows it', async () => {
    const email = newEmail();
    await identity.signUp({ name: 'Ana', email, password, locale: 'es' }, meta());
    await expect(identity.signIn({ email, password }, meta())).rejects.toMatchObject({
      code: 'EMAIL_NOT_VERIFIED',
    });
    await identity.verifyEmail({ token: sent[`verify:${email.toLowerCase()}`]! }, meta());
    await expect(identity.signIn({ email, password }, meta())).resolves.toMatchObject({
      twoFactorRequired: false,
    });
    // The link is spent: opening it again must not verify, or sign anyone in, a second time.
    await expect(
      identity.verifyEmail({ token: sent[`verify:${email.toLowerCase()}`]! }, meta()),
    ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  // Better Auth answers a duplicate like a new sign-up, so the form can't reveal
  // which emails have accounts. Nothing is created, sent or changed.
  it('treats a duplicate email like a new sign-up without touching the account', async () => {
    const email = await verifiedUser();
    delete sent[`verify:${email}`];
    await expect(
      identity.signUp(
        { name: 'Intruder', email, password: 'another passphrase', locale: 'en' },
        meta(),
      ),
    ).resolves.toBeUndefined();
    const users = await db.identity
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email));
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ name: 'Ana', locale: 'es', emailVerified: true });
    expect(sent[`verify:${email}`]).toBeUndefined();
    await expect(identity.signIn({ email, password }, meta())).resolves.toMatchObject({
      twoFactorRequired: false,
    });
  });

  it('refuses every sign-up while the operator keeps sign-up closed (ADR-059)', async () => {
    const closed = createIdentity({
      auth,
      db: db.identity,
      rateLimiter: createRateLimiter(db.identity, () => clock.now()),
      clock,
      signUpOpen: false,
    });
    const email = newEmail();
    await expect(
      closed.signUp({ name: 'Ana', email, password, locale: 'es' }, meta()),
    ).rejects.toMatchObject({ code: 'SIGN_UP_CLOSED' });
    const rows = await db.identity
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email.toLowerCase()));
    expect(rows).toHaveLength(0);
  });

  it('refuses a short password before reaching Better Auth', async () => {
    await expect(
      identity.signUp({ name: 'Ana', email: newEmail(), password: 'short', locale: 'es' }, meta()),
    ).rejects.toThrow();
  });

  it('rate-limits sign-in by email after five failures, even with the right password', async () => {
    const email = await verifiedUser();
    for (let i = 0; i < 5; i++) {
      await expect(
        identity.signIn({ email, password: 'wrong password!' }, meta()),
      ).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    }
    await expect(identity.signIn({ email, password }, meta())).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
  });

  it('limits sign-ups per IP address when the proxy reports one', async () => {
    const ip = `203.0.113.${randomUUID()}`;
    // A refusal is logged by its vector, never the address it counted (ADR-060).
    const warned: { message: string; fields: unknown }[] = [];
    const logged = createIdentity({
      auth,
      db: db.identity,
      rateLimiter: createRateLimiter(db.identity, () => clock.now(), {
        warn: (message, fields) => void warned.push({ message, fields }),
      }),
      clock,
    });
    for (let i = 0; i < 5; i++) {
      await logged.signUp(
        { name: 'Ana', email: newEmail(), password, locale: 'es' },
        { ip, headers: new Headers() },
      );
    }
    await expect(
      logged.signUp(
        { name: 'Ana', email: newEmail(), password, locale: 'es' },
        { ip, headers: new Headers() },
      ),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(warned).toEqual([
      {
        message: 'Rate limit: sign-up:ip',
        fields: { event: 'identity.rate_limited', reason: 'sign-up:ip' },
      },
    ]);
    expect(JSON.stringify(warned)).not.toContain(ip);
    // Local development reports no address: only the per-email limits apply.
    await expect(
      identity.signUp(
        { name: 'Ana', email: newEmail(), password, locale: 'es' },
        { ip: null, headers: new Headers() },
      ),
    ).resolves.toBeUndefined();
  });

  it('reads an active session without extending it, and ends it when idle', async () => {
    const email = await verifiedUser();
    const cookie = await cookieFor(email);
    const headers = new Headers({ cookie });

    const active = await identity.currentSession(headers);
    expect(active).toMatchObject({
      status: 'active',
      user: { email, locale: 'es', isSuperAdmin: false },
    });
    // Verifying the email also signs in, so the user has more than one session.
    const sessionId = active.status === 'active' ? active.sessionId : '';
    const [before] = await db.identity
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.id, sessionId));

    clock.set(new Date(Date.now() + 29 * 60_000).toISOString());
    await identity.currentSession(headers);
    const [after] = await db.identity
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.id, before!.id));
    expect(after?.lastActivityAt).toEqual(before?.lastActivityAt);
    expect(after?.expiresAt).toEqual(before?.expiresAt);

    clock.set(new Date(Date.now() + 31 * 60_000).toISOString());
    await expect(identity.currentSession(headers)).resolves.toEqual({ status: 'idle' });
    const gone = await db.identity
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.id, before!.id));
    expect(gone).toHaveLength(0);
  });

  it('ends a session at the idle timeout of its company (FR-USR-2)', async () => {
    const short = createIdentity({
      auth,
      db: db.identity,
      rateLimiter: createRateLimiter(db.identity, () => clock.now()),
      clock,
      idleMinutesFor: () => Promise.resolve(5),
    });
    const headers = new Headers({ cookie: await cookieFor(await verifiedUser()) });
    clock.set(new Date(Date.now() + 4 * 60_000).toISOString());
    await expect(short.currentSession(headers)).resolves.toMatchObject({ status: 'active' });
    clock.set(new Date(Date.now() + 6 * 60_000).toISOString());
    await expect(short.currentSession(headers)).resolves.toEqual({ status: 'idle' });
  });

  it('records real activity, at most once a minute, and never revives an idle session', async () => {
    const email = await verifiedUser();
    const headers = new Headers({ cookie: await cookieFor(email) });
    const state = await identity.currentSession(headers);
    const sessionId = state.status === 'active' ? state.sessionId : '';
    const lastActivity = async () =>
      (await db.identity.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId)))[0]
        ?.lastActivityAt;

    const start = await lastActivity();
    clock.set(new Date(Date.now() + 30_000).toISOString());
    await identity.recordActivity(headers);
    expect(await lastActivity()).toEqual(start);

    clock.set(new Date(Date.now() + 20 * 60_000).toISOString());
    await identity.recordActivity(headers);
    expect((await lastActivity())!.getTime()).toBeGreaterThan(start!.getTime());

    clock.set(new Date(Date.now() + 120 * 60_000).toISOString());
    const stale = await lastActivity();
    await identity.recordActivity(headers);
    expect(await lastActivity()).toEqual(stale);
  });

  it('changes only the signed-in user’s own name, trimmed, and never to blank (FR-USR-1)', async () => {
    const email = await verifiedUser();
    const other = await verifiedUser();
    const cookie = await cookieFor(email);
    await identity.changeName({ name: '  Jonathan Pillajo  ' }, meta(cookie));
    const names = async () =>
      new Map(
        (
          await db.identity
            .select({ email: schema.users.email, name: schema.users.name })
            .from(schema.users)
            .where(inArray(schema.users.email, [email, other]))
        ).map((row) => [row.email, row.name]),
      );
    expect(await names()).toEqual(
      new Map([
        [email, 'Jonathan Pillajo'],
        [other, 'Ana'],
      ]),
    );
    await expect(identity.changeName({ name: '   ' }, meta(cookie))).rejects.toThrow();
    // Without a session there is nobody to rename.
    await expect(identity.changeName({ name: 'Nadie' }, meta())).rejects.toThrow();
    expect((await names()).get(email)).toBe('Jonathan Pillajo');
  });

  it('changes the signed-in user’s password, signing out the other sessions (FR-USR-1)', async () => {
    const email = await verifiedUser();
    const kept = await cookieFor(email);
    const other = await cookieFor(email);
    const failure = (action: Promise<unknown>) =>
      action.then(
        () => 'it did not fail',
        (error: { code?: string }) => error.code ?? 'no code',
      );
    expect(
      await failure(
        identity.changePassword(
          { currentPassword: 'not my password', newPassword: 'a brand new password' },
          meta(kept),
        ),
      ),
    ).toBe('INVALID_CREDENTIALS');
    expect(
      await failure(
        identity.changePassword({ currentPassword: password, newPassword: 'short' }, meta(kept)),
      ),
    ).not.toBe('it did not fail');
    // Without a session there is nobody's password to change.
    expect(
      await failure(
        identity.changePassword(
          { currentPassword: password, newPassword: 'a brand new password' },
          meta(),
        ),
      ),
    ).toBe('SESSION_EXPIRED');

    await identity.changePassword(
      { currentPassword: password, newPassword: 'a brand new password' },
      meta(kept),
    );
    expect((await identity.currentSession(new Headers({ cookie: kept }))).status).toBe('active');
    expect((await identity.currentSession(new Headers({ cookie: other }))).status).toBe('none');
    await expect(cookieFor(email)).rejects.toThrow();
    expect(await cookieFor(email, 'a brand new password')).not.toBe('');
  });

  it('moves an account off the previous system’s bcrypt hash, and limits wrong guesses', async () => {
    const email = newEmail().toLowerCase();
    const [user] = await db.identity
      .insert(schema.users)
      .values({ name: 'Vieja', email, emailVerified: true })
      .returning({ id: schema.users.id });
    await db.identity.insert(schema.accounts).values({
      userId: user!.id,
      providerId: 'credential',
      accountId: user!.id,
      password: await bcrypt.hash(password, 4),
    });
    const cookie = await cookieFor(email);
    for (let attempt = 0; attempt < 5; attempt++)
      await expect(
        identity.changePassword(
          { currentPassword: 'wrong guess', newPassword: 'a brand new password' },
          meta(cookie),
        ),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(
      identity.changePassword(
        { currentPassword: password, newPassword: 'a brand new password' },
        meta(cookie),
      ),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });

    clock.set(new Date(Date.now() + 16 * 60_000).toISOString());
    await identity.changePassword(
      { currentPassword: password, newPassword: 'a brand new password' },
      meta(cookie),
    );
    const [account] = await db.identity
      .select({ password: schema.accounts.password })
      .from(schema.accounts)
      .where(eq(schema.accounts.userId, user!.id));
    expect(account!.password!.startsWith('$2')).toBe(false);
  });

  it('signs out everywhere', async () => {
    const email = await verifiedUser();
    const first = await cookieFor(email);
    await cookieFor(email);
    const [user] = await db.identity
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email));
    await identity.signOutEverywhere(meta(first));
    const left = await db.identity
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.userId, user!.id));
    expect(left).toHaveLength(0);
  });

  it('resets a password once per token and revokes existing sessions', async () => {
    const email = await verifiedUser();
    await cookieFor(email);
    await identity.requestPasswordReset({ email }, meta());
    const token = sent[`reset:${email}`]!;
    expect(await identity.resetLinkValid(token)).toBe(true);
    expect(await identity.resetLinkValid('not-a-real-token')).toBe(false);

    await identity.resetPassword({ token, password: 'a brand new passphrase' }, meta());
    // The page can tell a used link before anyone types a password.
    expect(await identity.resetLinkValid(token)).toBe(false);
    await expect(
      identity.resetPassword({ token, password: 'yet another passphrase' }, meta()),
    ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });

    const [user] = await db.identity
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email));
    const sessions = await db.identity
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.userId, user!.id));
    expect(sessions).toHaveLength(0);
    await expect(
      identity.signIn({ email, password: 'a brand new passphrase' }, meta()),
    ).resolves.toMatchObject({ twoFactorRequired: false });
  });

  it('replaces an unused reset link when another is requested', async () => {
    const email = await verifiedUser();
    delete sent[`reset:${email}`];
    await identity.requestPasswordReset({ email }, meta());
    const first = sent[`reset:${email}`]!;
    await identity.requestPasswordReset({ email }, meta());
    const second = sent[`reset:${email}`]!;
    expect(second).not.toBe(first);
    expect(await identity.resetLinkValid(first)).toBe(false);
    expect(await identity.resetLinkValid(second)).toBe(true);
    await expect(
      identity.resetPassword({ token: first, password: 'a brand new passphrase' }, meta()),
    ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    await identity.resetPassword({ token: second, password: 'a brand new passphrase' }, meta());
  });

  it('answers a reset request for an unknown email the same way', async () => {
    await expect(
      identity.requestPasswordReset({ email: newEmail() }, meta()),
    ).resolves.toBeUndefined();
  });

  it('prunes expired sessions, tokens and old rate-limit hits', async () => {
    const limiter = createRateLimiter(
      db.identity,
      () => new Date(Date.now() - 3 * 24 * 60 * 60_000),
    );
    await limiter.hit('sign-up:ip', randomUUID());
    const pruned = await pruneIdentityTables(db.identity, limiter, new Date());
    expect(pruned.rateLimitHits).toBeGreaterThanOrEqual(1);
  });

  it('gives the app role DELETE only on the credential tables (ADR-009, ADR-074)', async () => {
    const rows = await db.withSystem('privilege check', async (tx) => {
      const { rows } = await tx.executeSql<{ table_name: string }>(
        `SELECT table_name FROM information_schema.table_privileges
         WHERE grantee = current_user AND privilege_type = 'DELETE' AND table_schema = 'public'
         ORDER BY 1`,
      );
      return rows.map((row) => row.table_name);
    });
    expect(rows).toEqual([
      'jwks',
      'oauth_access_tokens',
      'oauth_client_assertions',
      'oauth_client_resources',
      'oauth_clients',
      'oauth_consents',
      'oauth_refresh_tokens',
      'oauth_resources',
      'rate_limit_hits',
      'sessions',
      'two_factors',
      'verifications',
    ]);
  });
});
