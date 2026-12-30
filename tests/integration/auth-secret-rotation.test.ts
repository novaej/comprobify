import { randomUUID } from 'node:crypto';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';
import {
  authSecretVersion,
  createAuth,
  createVerifiedUser,
  rotateAuthSecret,
  type Auth,
} from '@comprobify/core';
import { eq, schema, type Database } from '@comprobify/db';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDatabase } from './helpers';

// ADR-082: rotating AUTH_SECRET keeps every two-step setup working. The other files' secret is the
// old one here, and the last step puts every value back under it.
describe('AUTH_SECRET rotation', () => {
  const oldSecret = 'integration-test-secret-integration-test-secret';
  const newSecret = 'rotated-integration-secret-rotated-integration';
  const password = 'correct horse battery';
  let db: Database;

  const authWith = (secret: string, previousSecret?: string): Auth =>
    createAuth({
      db: db.identity,
      secret,
      previousSecret: previousSecret ?? null,
      appUrl: 'https://app.test',
      emails: { verification: () => Promise.resolve(), passwordReset: () => Promise.resolve() },
    });
  const cookieOf = (headers: Headers) =>
    (headers.getSetCookie?.() ?? [])
      .map((cookie) => cookie.split(';')[0])
      .filter(Boolean)
      .join('; ');

  // Signs in with password and code through `auth`: whether it opens this user's two-step secret.
  const signsIn = async (auth: Auth, email: string, totpSecret: string) => {
    const first = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
    const code = await createOTP(totpSecret).totp();
    const verified = await auth.api.verifyTOTP({
      body: { code },
      headers: new Headers({ cookie: cookieOf(first.headers) }),
      returnHeaders: true,
    });
    return cookieOf(verified.headers).includes('session_token');
  };

  // A two-step setup stored as production's are today: bare hex, from before versions.
  const legacyUser = async () => {
    const auth = authWith(oldSecret);
    const email = `rot.${randomUUID()}@example.com`;
    const { id } = await createVerifiedUser(auth, { name: 'Rita', email, password, locale: 'es' });
    const session = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
    const enabled = await auth.api.enableTwoFactor({
      body: { password },
      headers: new Headers({ cookie: cookieOf(session.headers) }),
    });
    if (enabled.method !== 'totp') throw new Error('expected a TOTP setup');
    const totpSecret = new TextDecoder().decode(
      base32.decode(new URL(enabled.totpURI).searchParams.get('secret')!),
    );
    await db.identity
      .update(schema.twoFactors)
      .set({ verified: true })
      .where(eq(schema.twoFactors.userId, id));
    await db.identity
      .update(schema.users)
      .set({ twoFactorEnabled: true })
      .where(eq(schema.users.id, id));
    const [row] = await db.identity
      .select()
      .from(schema.twoFactors)
      .where(eq(schema.twoFactors.userId, id));
    const versioned = {
      keys: new Map([[authSecretVersion(oldSecret), oldSecret]]),
      currentVersion: authSecretVersion(oldSecret),
    };
    const legacy = async (stored: string) =>
      symmetricEncrypt({
        key: oldSecret,
        data: await symmetricDecrypt({ key: versioned, data: stored }),
      });
    await db.identity
      .update(schema.twoFactors)
      .set({ secret: await legacy(row!.secret), backupCodes: await legacy(row!.backupCodes) })
      .where(eq(schema.twoFactors.id, row!.id));
    return { id, email, totpSecret };
  };

  beforeAll(() => {
    db = appDatabase();
  });

  afterAll(async () => {
    // Back under the secret the other files use, whatever failed above.
    await rotateAuthSecret(
      db.identity,
      { current: oldSecret, previous: newSecret },
      { commit: true },
    ).catch(() => undefined);
    await db.close();
  });

  it('reads the old secret during the rotation, then moves every value to the new one', async () => {
    const { id, email, totpSecret } = await legacyUser();
    await expect(signsIn(authWith(oldSecret), email, totpSecret)).resolves.toBe(true);

    // The new secret deployed, the old one kept readable: two-step still works.
    await expect(signsIn(authWith(newSecret, oldSecret), email, totpSecret)).resolves.toBe(true);

    const dry = await rotateAuthSecret(
      db.identity,
      { current: newSecret, previous: oldSecret },
      { commit: false },
    );
    expect(dry.reencrypted).toBeGreaterThanOrEqual(2);
    expect(dry.byVersion.legacy).toBeGreaterThanOrEqual(2);
    const [before] = await db.identity
      .select({ secret: schema.twoFactors.secret })
      .from(schema.twoFactors)
      .where(eq(schema.twoFactors.userId, id));
    expect(before!.secret.startsWith('$ba$')).toBe(false);

    const done = await rotateAuthSecret(
      db.identity,
      { current: newSecret, previous: oldSecret },
      { commit: true },
    );
    expect(done.reencrypted).toBe(dry.reencrypted);
    const again = await rotateAuthSecret(
      db.identity,
      { current: newSecret, previous: oldSecret },
      { commit: true },
    );
    expect(again.reencrypted).toBe(0);
    expect(again.byVersion).toEqual({ [String(authSecretVersion(newSecret))]: again.total });

    // The old secret removed: everything opens with the new one alone.
    await expect(signsIn(authWith(newSecret), email, totpSecret)).resolves.toBe(true);
  });

  it('changes nothing when a value opens with no configured secret', async () => {
    await expect(
      rotateAuthSecret(
        db.identity,
        { current: 'a-third-secret-a-third-secret-a-third-secret' },
        { commit: true },
      ),
    ).rejects.toThrow();
    await expect(
      rotateAuthSecret(db.identity, { current: newSecret, previous: oldSecret }, { commit: false }),
    ).resolves.toMatchObject({ reencrypted: 0 });
  });
});
