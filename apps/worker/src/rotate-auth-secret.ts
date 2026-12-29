// Operator only (ADR-082): re-encrypt every value Better Auth encrypted with AUTH_SECRET (two-step
// secrets and backup codes, the OAuth signing keys) under the current one, reading those still
// under AUTH_SECRET_PREVIOUS. A dry run unless --commit; a second run finds nothing to do.
// docs/guides/auth-secret-rotation.md is the procedure.
// Usage: pnpm rotate:auth-secret [--commit]
import { parseArgs } from 'node:util';
import { loadAuthSecretRotationEnv } from '@comprobify/config/env';
import { createLogger } from '@comprobify/config/logger';
import { rotateAuthSecret } from '@comprobify/core';
import { createDatabase } from '@comprobify/db';

const { values } = parseArgs({ options: { commit: { type: 'boolean', default: false } } });
const env = loadAuthSecretRotationEnv();
const logger = createLogger({ service: 'rotate-auth-secret', level: 'warn' });
const db = createDatabase({ connectionString: env.DATABASE_URL, logger, maxConnections: 1 });

try {
  await db.assertSafeConnection();
  const report = await rotateAuthSecret(
    db.identity,
    { current: env.AUTH_SECRET, previous: env.AUTH_SECRET_PREVIOUS },
    { commit: values.commit },
  );
  const current = String(report.currentVersion);
  console.log(`Current secret: version ${current}`);
  console.log(`Encrypted values: ${report.total}`);
  for (const [version, count] of Object.entries(report.byVersion))
    console.log(
      `  ${version === current ? `${version} (current)` : version === 'legacy' ? 'legacy (before versions)' : version}: ${count}`,
    );
  if (report.reencrypted === 0)
    console.log('Nothing to re-encrypt: every value is under the current secret.');
  else if (values.commit)
    console.log(`Re-encrypted ${report.reencrypted} under version ${current}.`);
  else
    console.log(
      `Dry run: ${report.reencrypted} would be re-encrypted, and every one of them opened. Add --commit.`,
    );
} catch (error) {
  console.error(`Nothing was changed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
