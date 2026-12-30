// Fills a database with made-up companies to work with (ADR-086, docs/guides/demo-data.md). Never in
// production. Locally run it with `pnpm db:seed`, which resets the database first.
// Usage: seed.ts [--super-admin <email>]
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadSeedEnv } from '@comprobify/config/env';
import { createLogger } from '@comprobify/config/logger';
import {
  createAuth,
  createKeyCipher,
  createVerifiedUser,
  resolvePlatformActor,
  setSuperAdmin,
  systemClock,
} from '@comprobify/core';
import { seedDemoData } from '@comprobify/core/testing';
import { createDatabase, eq, inOneTransaction, schema, type Database } from '@comprobify/db';

const { values } = parseArgs({ options: { 'super-admin': { type: 'string' } } });
const env = loadSeedEnv();
// Errors only: one of the documents fails to send on purpose.
const logger = createLogger({ service: 'seed', level: 'error' });
const db = createDatabase({ connectionString: env.DATABASE_URL, logger, maxConnections: 2 });

const authOn = (on: Database) =>
  createAuth({
    db: on.identity,
    secret: env.AUTH_SECRET,
    appUrl: env.APP_URL,
    emails: { verification: () => Promise.resolve(), passwordReset: () => Promise.resolve() },
  });

const { users } = schema;
const find = async (where: ReturnType<typeof eq>) =>
  (await db.identity.select().from(users).where(where).limit(1))[0];

// The account that owns the companies: the one named, made if it's new, or the super admin there is.
async function operator() {
  const email = values['super-admin']?.trim().toLowerCase();
  const found = await find(email ? eq(users.email, email) : eq(users.isSuperAdmin, true));
  if (found?.isSuperAdmin) return { id: found.id, email: found.email, created: false };
  if (!email) throw new Error('No super admin here: name one with --super-admin <email>');
  const { id } =
    found ??
    (await createVerifiedUser(authOn(db), {
      name: 'Operador',
      email,
      password: env.SEED_PASSWORD,
      locale: 'es',
    }));
  // The app's role can't set the flag (ADR-010).
  const owner = createDatabase({
    connectionString: env.MIGRATION_DATABASE_URL,
    logger,
    maxConnections: 1,
    role: 'owner',
  });
  try {
    await setSuperAdmin(owner.identity, email, true);
  } finally {
    await owner.close();
  }
  return { id, email, created: !found };
}

// The operator's own company, from .env: its name, RUC and signature are never in the repo.
function ownCompany() {
  const { SEED_COMPANY_RUC: ruc, SEED_COMPANY_NAME: legalName } = env;
  if (!ruc || !legalName) return undefined;
  const { SEED_COMPANY_P12: path, SEED_COMPANY_P12_PASSWORD: p12Password } = env;
  if (!path || !p12Password) return { ruc, legalName };
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  const file = readFileSync(resolve(root, path.replace(/^~(?=\/)/, homedir())));
  return { ruc, legalName, certificate: { file, password: p12Password } };
}

try {
  await db.assertSafeConnection();
  const own = ownCompany();
  const admin = await operator();
  // All or nothing: a seed that fails halfway leaves the database empty, to run again.
  const { companies, accounts } = await inOneTransaction(
    { connectionString: env.DATABASE_URL, logger, commit: true },
    async (tx) =>
      seedDemoData({
        db: tx,
        auth: authOn(tx),
        operator: await resolvePlatformActor(tx.identity, { userId: admin.id, clock: systemClock }),
        keyCipher: createKeyCipher(env.CERT_ENCRYPTION_KEY),
        logger,
        issue: {
          appEnv: env.APP_ENV,
          providerRuc: env.OPERATOR_RUC ?? null,
          consumerFinalMaxAmount: env.CONSUMER_FINAL_MAX_AMOUNT,
        },
        password: env.SEED_PASSWORD,
        ...(own ? { own } : {}),
        log: (line) => console.log(`  ${line}`),
      }),
  );
  console.log('\nCompanies');
  for (const { name, about } of companies) console.log(`  ${name}: ${about}`);
  console.log('\nAccounts');
  console.log(
    `  ${admin.email}: super admin${admin.created ? ', with the password below' : ', with the password it had'}`,
  );
  for (const { email, about } of accounts) console.log(`  ${email}: ${about}`);
  console.log(
    env.APP_ENV === 'local' ? `\nPassword: ${env.SEED_PASSWORD}` : '\nPassword: SEED_PASSWORD',
  );
} catch (error) {
  console.error(`Not seeded: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
