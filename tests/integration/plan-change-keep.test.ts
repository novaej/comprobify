import { randomUUID } from 'node:crypto';
import {
  applyDueRenewal,
  cancelScheduledChange,
  createKeyCipher,
  fixedClock,
  getPayment,
  hasFeature,
  onboardOrganization,
  openRenewal,
  previewPlanChange,
  requestPlanChange,
  resolveActor,
  reviewPayment,
  startPaidPlan,
  submitProof,
  type ActorContext,
  type CreatedOrganization,
  type PaymentView,
  type PlatformActor,
} from '@comprobify/core';
import { createTestP12, testRuc } from '@comprobify/core/testing';
import { schema, type Database } from '@comprobify/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDatabase, superAdmin, testNotice } from './helpers';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

// ADR-078: a plan change keeps, as add-ons, modules the new plan lacks. The API is kept unless
// the company says otherwise; it's coming soon in the test database, so Facturación masiva
// (in Empresa, not in Negocio) stands in for it. Placeholder prices: Emprende 9.90, Negocio
// 29.90, Empresa 79.90, Facturación masiva 15.00, Inventario 15.00.
describe('keeping modules through a plan change', () => {
  const clock = fixedClock('2026-11-10T15:00:00Z');
  let db: Database;
  let operator: PlatformActor;
  let org: CreatedOrganization;
  let ownerId: string;

  const owner = (): Promise<ActorContext> =>
    resolveActor(db, { userId: ownerId, tenantId: org.twinTenantId, clock });
  const at = (date: string) => clock.set(`${date}T15:00:00Z`);
  const failure = async (action: Promise<unknown>) => {
    try {
      await action;
    } catch (error) {
      return (error as { code?: string }).code ?? String(error);
    }
    return 'it did not fail';
  };
  const sql = (text: string, values: unknown[] = []) =>
    db.withSystem('test: keeping modules', ({ executeSql }) => executeSql(text, values));
  const plan = async () =>
    (
      (
        await sql(
          `SELECT p.key FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = $1`,
          [org.realTenantId],
        )
      ).rows[0] as { key: string }
    ).key;
  // The company's add-ons, in the company and its twin.
  const addOns = async () =>
    (
      await sql(
        `SELECT m.key, i.tenant_id = $1 AS real, i.starts_at::date::text AS starts
         FROM subscription_items i JOIN modules m ON m.id = i.module_id
         WHERE i.tenant_id = ANY($2) AND i.kind = 'MODULE' AND i.active
         ORDER BY m.key, real`,
        [org.realTenantId, [org.realTenantId, org.twinTenantId]],
      )
    ).rows;
  const pay = async (payment: PaymentView | null) => {
    expect(payment).not.toBeNull();
    await submitProof(
      await owner(),
      db,
      { paymentId: payment!.id, reference: 'SPI-1', files: [{ filename: 'p.png', content: PNG }] },
      testNotice,
    );
    await reviewPayment(
      { ...operator, clock },
      db,
      { paymentId: payment!.id, decision: 'VERIFIED' },
      testNotice,
    );
  };

  beforeAll(async () => {
    db = appDatabase();
    operator = await superAdmin(db);
    const [user] = await db.identity
      .insert(schema.users)
      .values({ name: 'Owner', email: `keep.${randomUUID()}@example.com`, emailVerified: true })
      .returning({ id: schema.users.id });
    ownerId = user!.id;
    const ruc = testRuc();
    org = await onboardOrganization(
      db,
      {
        ownerUserId: ownerId,
        ruc,
        legalName: 'Kappa Keep S.A.',
        tradeName: null,
        mainAddress: 'Quito',
        requiredAccounting: false,
        branch: { code: '001', name: 'Matriz', address: 'Quito' },
        issuePointCode: '001',
        certificate: {
          file: createTestP12({
            ruc,
            notBefore: new Date('2026-01-01'),
            notAfter: new Date('2028-12-31'),
          }),
          password: 'secret',
        },
        logo: null,
      },
      { keyCipher: createKeyCipher('d4'.repeat(32)), clock },
    );
    at('2026-11-10');
    await pay(
      await startPaidPlan(await owner(), db, { planKey: 'ENTERPRISE', interval: 'MONTHLY' }),
    );
  });

  afterAll(async () => {
    await db.close();
  });

  it('offers what the new plan lacks, keeps only what was asked, and prices it', async () => {
    at('2026-11-20');
    const quote = await previewPlanChange(await owner(), db, {
      planKey: 'BUSINESS',
      interval: 'MONTHLY',
    });
    expect(quote).toMatchObject({ when: 'PERIOD_END', renewal: '29.90', keeping: [] });
    expect(quote.keepable.map((module) => module.key)).toEqual(
      expect.arrayContaining(['BULK_INVOICING']),
    );
    // Coming soon, so not offered.
    expect(quote.keepable.map((module) => module.key)).not.toContain('ADVANCED_REPORTS');
    expect(
      await previewPlanChange(await owner(), db, {
        planKey: 'BUSINESS',
        interval: 'MONTHLY',
        keep: ['BULK_INVOICING'],
      }),
    ).toMatchObject({ when: 'PERIOD_END', renewal: '44.90', keeping: ['BULK_INVOICING'] });
    // Negocio has Inventario already: nothing to keep.
    expect(
      await failure(
        requestPlanChange(await owner(), db, {
          planKey: 'BUSINESS',
          interval: 'MONTHLY',
          keep: ['INVENTORY'],
        }),
      ),
    ).toBe('MODULE_NOT_KEEPABLE');
  });

  it('starts a kept module with a plan due at the period end, and drops it with the change', async () => {
    await requestPlanChange(await owner(), db, {
      planKey: 'BUSINESS',
      interval: 'MONTHLY',
      keep: ['BULK_INVOICING'],
    });
    expect(await addOns()).toEqual([
      { key: 'BULK_INVOICING', real: false, starts: '2026-12-10' },
      { key: 'BULK_INVOICING', real: true, starts: '2026-12-10' },
    ]);
    await cancelScheduledChange(await owner(), db);
    expect(await addOns()).toEqual([]);

    // Asked again, the renewal charges Negocio and what it keeps, and the module stays.
    await requestPlanChange(await owner(), db, {
      planKey: 'BUSINESS',
      interval: 'MONTHLY',
      keep: ['BULK_INVOICING'],
    });
    const renewal = await db.withSystem('test: open the renewal', ({ db: tx }) =>
      openRenewal(tx, org.realTenantId, clock.now()),
    );
    expect(renewal).toMatchObject({ purpose: 'RENEWAL', baseAmount: '44.90' });
    await pay(await getPayment(await owner(), db, renewal!.id));
    await db.withSystem('test: the day the period starts', ({ db: tx }) =>
      applyDueRenewal(tx, org.realTenantId, new Date('2026-12-10T11:00:00Z')),
    );
    at('2026-12-11');
    expect(await plan()).toBe('BUSINESS');
    expect(hasFeature(await owner(), 'BULK_INVOICING')).toBe(true);
  });

  it('adds a kept module once a change paid now is verified', async () => {
    // A plan of this test's own, drafted so no other test sees it: Inventario, at 5.00.
    const key = `KEEP_${randomUUID().slice(0, 8).toUpperCase()}`;
    await sql(
      `WITH p AS (
         INSERT INTO plans (key, name_es, name_en, status, self_service, sort_order)
         VALUES ($1, 'Prueba', 'Test', 'DRAFT', true, 999) RETURNING id
       ), m AS (
         INSERT INTO plan_modules (plan_id, module_id)
         SELECT p.id, modules.id FROM p, modules WHERE modules.key IN ('INVOICING', 'INVENTORY')
       )
       INSERT INTO prices (kind, plan_id, amount, status, effective_on, published_at)
       SELECT 'PLAN', p.id, 5.00, 'PUBLISHED', '2026-01-01', now() FROM p`,
      [key],
    );
    await sql(
      `UPDATE subscriptions SET plan_id = (SELECT id FROM plans WHERE key = $1)
       WHERE tenant_id = ANY($2)`,
      [key, [org.realTenantId, org.twinTenantId]],
    );
    // Emprende 9.90 + Inventario 15.00 + Facturación masiva 15.00 against 5.00 + 15.00: now.
    const result = await requestPlanChange(await owner(), db, {
      planKey: 'STARTER',
      interval: 'MONTHLY',
      keep: ['INVENTORY'],
    });
    expect(result.applied).toBe('NOW');
    const payment = result.applied === 'NOW' ? result.payment : null;
    expect(payment).toMatchObject({ purpose: 'TIER_CHANGE' });
    expect(await addOns()).not.toContainEqual(expect.objectContaining({ key: 'INVENTORY' }));
    await pay(payment);
    expect(await plan()).toBe('STARTER');
    expect(await addOns()).toEqual(
      expect.arrayContaining([
        { key: 'INVENTORY', real: true, starts: null },
        { key: 'INVENTORY', real: false, starts: null },
      ]),
    );
    expect(hasFeature(await owner(), 'INVENTORY')).toBe(true);
  });
});
