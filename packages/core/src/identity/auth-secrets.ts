import { createHash } from 'node:crypto';
import { eq, schema, type IdentityDb } from '@comprobify/db';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';

// ADR-082: AUTH_SECRET, and during a rotation the one it replaces. The current secret signs
// cookies and encrypts; the previous one only still opens what it encrypted.
export type AuthSecrets = { current: string; previous?: string | undefined };

// Better Auth stores a number with each value it encrypts, naming the secret. It comes from the
// secret itself, so the environment holds only the secrets.
export const authSecretVersion = (secret: string) =>
  parseInt(createHash('sha256').update(secret).digest('hex').slice(0, 7), 16);

// What Better Auth takes. Its `secret` opens values from before versions (bare hex), which were
// written under the secret in force then: the previous one during the first rotation.
export function betterAuthSecrets({ current, previous }: AuthSecrets) {
  return {
    secret: previous ?? current,
    secrets: [current, ...(previous ? [previous] : [])].map((value) => ({
      version: authSecretVersion(value),
      value,
    })),
  };
}

const keyOf = (secrets: AuthSecrets) => {
  const { secret, secrets: list } = betterAuthSecrets(secrets);
  return {
    keys: new Map(list.map((entry) => [entry.version, entry.value])),
    currentVersion: list[0]!.version,
    legacySecret: secret,
  };
};

const versionOf = (stored: string) => /^\$ba\$(\d+)\$/.exec(stored)?.[1] ?? 'legacy';

export type AuthSecretReport = {
  // Every encrypted value: each two-step setup's secret and backup codes, and the OAuth signing keys.
  total: number;
  reencrypted: number;
  // How many each secret's version held before; `legacy` for values from before versions.
  byVersion: Record<string, number>;
  currentVersion: number;
};

// ADR-082: after AUTH_SECRET changes (the old one as AUTH_SECRET_PREVIOUS), every value Better Auth
// encrypted with it is written again under the new one. One transaction: all or none, and a value
// no secret opens rolls it back. Running it again changes nothing.
export async function rotateAuthSecret(
  db: IdentityDb,
  secrets: AuthSecrets,
  options: { commit: boolean },
): Promise<AuthSecretReport> {
  const key = keyOf(secrets);
  const current = String(key.currentVersion);
  const byVersion: Record<string, number> = {};
  let total = 0;
  let reencrypted = 0;
  const rewrite = async (stored: string): Promise<string | null> => {
    total += 1;
    const version = versionOf(stored);
    byVersion[version] = (byVersion[version] ?? 0) + 1;
    if (version === current) return null;
    reencrypted += 1;
    const data = await symmetricDecrypt({ key, data: stored });
    return symmetricEncrypt({ key, data });
  };
  await db.transaction(async (tx) => {
    const { twoFactors, jwks } = schema;
    const setups = await tx
      .select({ id: twoFactors.id, secret: twoFactors.secret, codes: twoFactors.backupCodes })
      .from(twoFactors)
      .for('update');
    for (const setup of setups) {
      const secret = await rewrite(setup.secret);
      const codes = await rewrite(setup.codes);
      if ((secret || codes) && options.commit)
        await tx
          .update(twoFactors)
          .set({ ...(secret ? { secret } : {}), ...(codes ? { backupCodes: codes } : {}) })
          .where(eq(twoFactors.id, setup.id));
    }
    // The JWT plugin keeps each private key as the JSON of its encrypted string.
    const keys = await tx
      .select({ id: jwks.id, privateKey: jwks.privateKey })
      .from(jwks)
      .for('update');
    for (const row of keys) {
      const stored: unknown = JSON.parse(row.privateKey);
      if (typeof stored !== 'string') throw new Error('An OAuth signing key is not encrypted');
      const next = await rewrite(stored);
      if (next && options.commit)
        await tx
          .update(jwks)
          .set({ privateKey: JSON.stringify(next) })
          .where(eq(jwks.id, row.id));
    }
  });
  return { total, reencrypted, byVersion, currentVersion: key.currentVersion };
}
