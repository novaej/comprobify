import { loadTestEnv } from '@comprobify/config/env';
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
import { runMigrations } from '@comprobify/db/migrator';

export default async function setup(): Promise<void> {
  const url = loadTestEnv().TEST_MIGRATION_DATABASE_URL;
  await runMigrations(url);
  await installJobs(url);
  const owner = createDatabase({
    connectionString: url,
    logger: createLogger({ service: 'test', level: 'warn' }),
    role: 'owner',
  });
  await syncCatalog(owner);
  await syncPrices(owner);
  await syncEmailTemplates(owner);
  await assignDefaultPlans(owner);
  // The legal texts as the super admin would publish them (ADR-076), so companies can accept.
  await syncAgreementDrafts(owner);
  await owner.withSystem('test setup: publish the legal texts', ({ executeSql }) =>
    executeSql(
      `UPDATE agreement_templates SET status = 'PUBLISHED', published_at = now() WHERE status = 'DRAFT'`,
    ),
  );
  await owner.close();
}
