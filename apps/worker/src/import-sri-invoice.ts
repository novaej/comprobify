// Operator only (ADR-049): bring one factura the company issued outside Comprobify, such
// as with SRI's free system, read back from SRI by its access key. A dry run unless --commit.
// docs/guides/sri-invoice-import.md is the procedure.
// Usage: pnpm import:sri-invoice --ruc <ruc> --access-key <49 digits> --as <email>
//          [--leave-unpaid] [--commit]
import { parseArgs } from 'node:util';
import { loadSriInvoiceImportEnv } from '@comprobify/config/env';
import { createLogger } from '@comprobify/config/logger';
import {
  createSriClient,
  importSriInvoice,
  isDomainError,
  sriInvoiceActor,
  systemClock,
} from '@comprobify/core';
import { inOneTransaction } from '@comprobify/db';

const { values } = parseArgs({
  options: {
    ruc: { type: 'string' },
    'access-key': { type: 'string' },
    as: { type: 'string' },
    'leave-unpaid': { type: 'boolean', default: false },
    commit: { type: 'boolean', default: false },
  },
});
if (!values.ruc || !values['access-key'] || !values.as) {
  console.error(
    'Usage: pnpm import:sri-invoice --ruc <ruc> --access-key <49 digits> --as <email> [--leave-unpaid] [--commit]',
  );
  process.exit(1);
}

const env = loadSriInvoiceImportEnv();
const logger = createLogger({ service: 'import-sri-invoice', level: 'warn' });
// The real SRI, never the mock: it only reads what SRI already holds.
const sri = createSriClient({
  logger,
  baseUrls: {
    ...(env.SRI_TEST_URL ? { '1': env.SRI_TEST_URL } : {}),
    ...(env.SRI_PRODUCTION_URL ? { '2': env.SRI_PRODUCTION_URL } : {}),
  },
  timeoutMs: env.SRI_TIMEOUT_MS,
});

const commit = values.commit;
try {
  const result = await inOneTransaction(
    { connectionString: env.DATABASE_URL, logger, commit },
    async (db) => {
      await db.assertSafeConnection();
      const actor = await sriInvoiceActor(db, {
        ruc: values.ruc!,
        email: values.as!,
        clock: systemClock,
      });
      return importSriInvoice(actor, db, sri, {
        accessKey: values['access-key']!,
        markCollected: !values['leave-unpaid'],
      });
    },
  );
  console.log(`Factura ${result.number}, issued ${result.issueDate}, to ${result.buyer}`);
  console.log(
    `  total ${result.total}${result.collected ? ', marked collected' : ', left unpaid'}`,
  );
  if (result.clientCreated) console.log('  its buyer added as a client');
  console.log(
    result.nextInvoice
      ? `  next factura here: ${result.nextInvoice}`
      : '  the issue point’s next number was already past it',
  );
  console.log(
    commit
      ? `\nCommitted: document ${result.documentId}.`
      : '\nDry run: nothing was kept. Add --commit to keep it.',
  );
} catch (error) {
  if (isDomainError(error))
    console.error(`\nRefused (${error.code}): ${error.message}`, error.details ?? '');
  else console.error('\nThe import failed: nothing was kept.', error);
  process.exitCode = 1;
}
