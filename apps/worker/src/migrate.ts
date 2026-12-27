import { loadMigrateEnv } from '@comprobify/config/env';
import { createLogger } from '@comprobify/config/logger';
import {
  assignDefaultPlans,
  installJobs,
  syncAgreementDrafts,
  syncCatalog,
  syncEmailTemplates,
  syncPrices,
} from '@comprobify/core';
import { createDatabase } from '@comprobify/db';
import { rebuildIndexes, runMigrations } from '@comprobify/db/migrator';

const env = loadMigrateEnv();
const logger = createLogger({
  service: 'migrate',
  level: env.LOG_LEVEL,
  pretty: env.LOG_FORMAT === 'pretty',
  betterstackSourceToken: env.BETTERSTACK_SOURCE_TOKEN,
  betterstackIngestingHost: env.BETTERSTACK_INGESTING_HOST,
});

await runMigrations(env.MIGRATION_DATABASE_URL);
const jobs = await installJobs(env.MIGRATION_DATABASE_URL);
// ADR-005: the worker only reports bloat in pg-boss's indexes; the owner rebuilds them here.
const rebuild = await rebuildIndexes(env.MIGRATION_DATABASE_URL, jobs.reindex);
for (const statement of rebuild.rebuilt)
  logger.info(`Rebuilt: ${statement}`, { event: 'jobs.reindexed' });
for (const { statement, error } of rebuild.failed)
  logger.warn(`Not rebuilt, left for the next deploy: ${statement}`, {
    event: 'jobs.reindex_failed',
    reason: error,
  });

// It runs while the old web and worker still hold their share (ADR-054).
const owner = createDatabase({
  connectionString: env.MIGRATION_DATABASE_URL,
  logger,
  maxConnections: 2,
  role: 'owner',
});
try {
  // ADR-011: new feature keys, and starting modules and plans missing by key.
  const catalog = await syncCatalog(owner);
  const added = [...catalog.features, ...catalog.modules, ...catalog.plans];
  if (added.length > 0)
    logger.info(`Synced the plan catalog: ${added.join(', ')}`, { event: 'catalog.synced' });
  // ADR-027: placeholder prices for whatever has none; the super admin sets the real ones.
  const priced = await syncPrices(owner);
  if (priced.length > 0)
    logger.info(`Placeholder prices for ${priced.join(', ')}`, { event: 'prices.seeded' });
  // ADR-037: today's email texts as version 1 for any template and language that has none.
  const seeded = await syncEmailTemplates(owner);
  if (seeded.length > 0)
    logger.info(`Seeded email templates: ${seeded.join(', ')}`, {
      event: 'email_templates.seeded',
    });
  const assigned = await assignDefaultPlans(owner);
  if (assigned > 0)
    logger.info(`Put ${assigned} tenants on the default plan`, { event: 'plans.defaulted' });
  // FR-ONB-8 (ADR-076): a legal text edited in the repo is the draft of its next version, which
  // the super admin publishes.
  const drafted = await syncAgreementDrafts(owner);
  if (drafted.length > 0)
    logger.info(`Drafted legal texts: ${drafted.join(', ')}`, {
      event: 'agreements.drafted',
    });
} finally {
  await owner.close();
}
logger.info('Migrations applied', { event: 'db.migrated' });
