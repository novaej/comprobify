// Operator only: brings the plans, their limits and every price to the launch catalog
// (packages/core/src/platform/launch-catalog.ts), through the platform area's own functions. A
// dry run unless --commit; running it again changes only what differs.
// Usage: pnpm catalog:apply --super-admin <email> [--commit]
import { parseArgs } from 'node:util';
import { loadCatalogApplyEnv } from '@comprobify/config/env';
import { createLogger, withLogContext } from '@comprobify/config/logger';
import {
  applyLaunchCatalog,
  createJobs,
  isDomainError,
  platformActorByEmail,
  systemClock,
  type AppliedChange,
} from '@comprobify/core';
import { inOneTransaction } from '@comprobify/db';
import { randomUUID } from 'node:crypto';

const { values } = parseArgs({
  options: { 'super-admin': { type: 'string' }, commit: { type: 'boolean', default: false } },
});
if (!values['super-admin']) {
  console.error('Usage: pnpm catalog:apply --super-admin <email> [--commit]');
  process.exit(1);
}

const env = loadCatalogApplyEnv();
const logger = createLogger({ service: 'catalog-apply', level: 'warn' });
const commit = values.commit;

const describe = (change: AppliedChange): string => {
  switch (change.kind) {
    case 'MODULE_ADD':
      return `${change.plan}: add ${change.module}`;
    case 'MODULE_REMOVE':
      return `${change.plan}: remove ${change.module}`;
    case 'LIMIT':
      return `${change.plan}: ${change.feature} ${change.from === undefined ? 'not set' : (change.from ?? 'unlimited')} → ${change.to ?? 'unlimited'}`;
    case 'PRICE':
      return `${change.label}: ${change.from ?? 'no price'} → ${change.to}${change.effectiveOn ? ` from ${change.effectiveOn}` : ''}${change.notice ? ' (paying companies told)' : ''}`;
    case 'MISSING_PLAN':
      return `${change.plan}: not in this database, left out`;
  }
};

// Notices, if any, are queued in the run's own transaction: a dry run sends none.
const jobs = createJobs({
  connectionString: env.DATABASE_URL,
  role: 'web',
  maxConnections: 1,
  logger,
});
try {
  await jobs.start();
  const applied = await withLogContext({ traceId: randomUUID() }, () =>
    inOneTransaction({ connectionString: env.DATABASE_URL, logger, commit }, async (db) => {
      await db.assertSafeConnection();
      const actor = await platformActorByEmail(db.identity, values['super-admin']!, systemClock);
      return applyLaunchCatalog(actor, db, { jobs, appUrl: env.APP_URL });
    }),
  );
  if (applied.length === 0) console.log('The catalog is already the launch catalog.');
  for (const change of applied) console.log(`  ${describe(change)}`);
  console.log(
    commit
      ? `\nCommitted ${applied.length} changes.`
      : `\nDry run: ${applied.length} changes, nothing kept. Add --commit to keep them.`,
  );
} catch (error) {
  if (isDomainError(error)) {
    console.error(`\nRefused (${error.code}): ${error.message}`, error.details ?? '');
    process.exitCode = 1;
  } else throw error;
} finally {
  await jobs.stop();
}
