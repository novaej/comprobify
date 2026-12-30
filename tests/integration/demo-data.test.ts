import { createAuth, createKeyCipher } from '@comprobify/core';
import { createTestP12, seedDemoData, testRuc } from '@comprobify/core/testing';
import { inOneTransaction, schema, type Database } from '@comprobify/db';
import { describe, expect, it } from 'vitest';
import { appUrl, superAdmin, testLogger } from './helpers';

// ADR-086: `pnpm db:seed` goes through core's functions, so a rule that changes shows here first.
describe('the demo data', () => {
  // Rolled back: the other files share this database, and the seed sets its prices.
  const rolledBack = (run: (db: Database) => Promise<void>) =>
    inOneTransaction({ connectionString: appUrl, logger: testLogger(), commit: false }, run);

  // Signs some sixty documents: seconds here, more on CI.
  it(
    'fills the companies, queues nothing, and refuses a second run',
    () =>
      rolledBack(async (db) => {
        const queued = async () =>
          (
            await db.withSystem('test: count the queue', ({ executeSql }) =>
              executeSql<{ n: number }>('SELECT count(*)::int AS n FROM pgboss.job'),
            )
          ).rows[0]!.n;
        const before = await queued();
        // The operator's own, with a signature given to it.
        const ruc = testRuc();
        const own = {
          ruc,
          legalName: 'Mi Empresa',
          certificate: { file: createTestP12({ ruc, password: 'mine' }), password: 'mine' },
        };
        const seed = async () =>
          seedDemoData({
            db,
            auth: createAuth({
              db: db.identity,
              secret: 'integration-test-secret-integration-test-secret',
              appUrl: 'https://app.test',
              emails: {
                verification: () => Promise.resolve(),
                passwordReset: () => Promise.resolve(),
              },
            }),
            operator: await superAdmin(db),
            keyCipher: createKeyCipher('c7'.repeat(32)),
            logger: testLogger(),
            issue: { appEnv: 'local', providerRuc: null, consumerFinalMaxAmount: '50.00' },
            password: 'demo-password-for-tests',
            own,
          });
        const { companies, accounts } = await seed();
        expect(companies.map((company) => company.name)[0]).toBe('Mi Empresa');
        expect(companies).toHaveLength(4);
        expect(accounts).toHaveLength(6);
        expect(await queued()).toBe(before);

        const found = await db.withSystem('test: read the demo company', async ({ db: tx }) => {
          const tenants = await tx.select().from(schema.tenants);
          const { id } = tenants.find((row) => row.legalName === companies[1]!.name && row.liveAt)!;
          const of = <T extends { tenantId: string }>(rows: T[]) =>
            rows.filter((row) => row.tenantId === id);
          const mine = tenants.filter((row) => row.ruc === ruc).map((row) => row.id);
          const everyProduct = await tx.select().from(schema.products);
          const everyDocument = await tx.select().from(schema.documents);
          return {
            mine: mine.map((id) => ({
              products: everyProduct.filter((row) => row.tenantId === id).length,
              documents: everyDocument.filter((row) => row.tenantId === id).length,
            })),
            documents: of(everyDocument),
            sales: of(await tx.select().from(schema.saleOrders)),
            purchases: of(await tx.select().from(schema.purchaseOrders)),
            items: of(await tx.select().from(schema.bulkBatchItems)),
          };
        });
        // Both sides of it have the catalog, and neither a document.
        expect(found.mine).toEqual([
          { products: 3, documents: 0 },
          { products: 3, documents: 0 },
        ]);
        const statuses = (rows: { status: string }[]) =>
          [...new Set(rows.map((r) => r.status))].sort();
        // Every one but PENDING_SEND, which lasts only while a document is being sent.
        expect(statuses(found.documents)).toEqual([
          'AUTHORIZED',
          'NOT_AUTHORIZED',
          'RECEIVED',
          'RETURNED',
          'SEND_FAILED',
          'SIGNED',
          'VOIDED',
        ]);
        expect(new Set(found.documents.map((row) => row.documentType))).toEqual(
          new Set(['01', '04', '06']),
        );
        expect(statuses(found.sales)).toEqual([
          'CANCELLED',
          'CONFIRMED',
          'DRAFT',
          'INVOICED',
          'PARTIALLY_INVOICED',
        ]);
        expect(statuses(found.purchases)).toEqual([
          'CANCELLED',
          'DRAFT',
          'PARTIALLY_RECEIVED',
          'RECEIVED',
          'SENT',
        ]);
        expect(statuses(found.items)).toEqual(['CREATED', 'FAILED']);

        await expect(seed()).rejects.toThrow('already has the demo data');
      }),
    60_000,
  );
});
