import { randomUUID } from 'node:crypto';
import {
  createOrganization,
  fixedClock,
  quotaUsage,
  resolveActor,
  goLive,
  reviewPayment,
  runBillingDay,
  setBilling,
  startPaidPlan,
  submitProof,
  type CreatedOrganization,
  type PlatformActor,
} from '@comprobify/core';
import { testRuc } from '@comprobify/core/testing';
import { schema, type Database } from '@comprobify/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDatabase, superAdmin, testLogger, testNotice } from './helpers';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

// ADR-087: a company that paid for a month and is then made complimentary. Each pays for Emprende
// on 10 November 2026, so its period ends on 10 December.
describe('a paid period under complimentary', () => {
  const clock = fixedClock('2026-11-10T15:00:00Z');
  let db: Database;
  let operator: PlatformActor;

  type Company = { org: CreatedOrganization; ownerId: string };
  const at = (date: string) => clock.set(`${date}T11:00:00Z`);
  const run = () => runBillingDay({ db, clock, logger: testLogger(), ...testNotice });
  const actor = (company: Company, tenantId = company.org.realTenantId) =>
    resolveActor(db, { userId: company.ownerId, tenantId, clock });
  const complimentary = (company: Company, on: boolean) =>
    setBilling(
      { ...operator, clock },
      db,
      on
        ? { realTenantId: company.org.realTenantId, complimentary: true, reason: 'Socio' }
        : { realTenantId: company.org.realTenantId, complimentary: false },
    );
  // The company and its twin, which must always agree.
  const subscriptions = async (company: Company) =>
    (
      await db.withSystem('test: read the subscriptions', ({ executeSql }) =>
        executeSql<{ plan: string; status: string; start: string; end: string | null }>(
          `SELECT p.key AS plan, s.status, s.period_start::text AS start, s.period_end::text AS "end"
           FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.tenant_id = ANY($1)`,
          [[company.org.realTenantId, company.org.twinTenantId]],
        ),
      )
    ).rows;
  const both = (expected: object): unknown[] => [
    expect.objectContaining(expected),
    expect.objectContaining(expected),
  ];
  const openPayments = async (company: Company) =>
    (
      await db.withSystem('test: read the payments', ({ executeSql }) =>
        executeSql(`SELECT id FROM payments WHERE tenant_id = $1 AND status = 'PENDING'`, [
          company.org.realTenantId,
        ]),
      )
    ).rows.length;

  const paying = async (name: string): Promise<Company> => {
    at('2026-11-10');
    const [user] = await db.identity
      .insert(schema.users)
      .values({ name: 'Owner', email: `cp.${randomUUID()}@example.com`, emailVerified: true })
      .returning({ id: schema.users.id });
    const org = await createOrganization(
      db,
      {
        ownerUserId: user!.id,
        ruc: testRuc(),
        legalName: name,
        tradeName: null,
        mainAddress: 'Quito',
        branch: { code: '001', name: 'Matriz', address: null },
        issuePointCode: '001',
      },
      { clock },
    );
    const company = { org, ownerId: user!.id };
    const owner = await actor(company, org.twinTenantId);
    await goLive(owner, db, { requireAgreements: false });
    const { id } = await startPaidPlan(owner, db, { planKey: 'STARTER', interval: 'MONTHLY' });
    await submitProof(
      owner,
      db,
      { paymentId: id, reference: 'SPI-1', files: [{ filename: 'p.png', content: PNG }] },
      testNotice,
    );
    await reviewPayment(
      { ...operator, clock },
      db,
      { paymentId: id, decision: 'VERIFIED' },
      testNotice,
    );
    return company;
  };

  beforeAll(async () => {
    db = appDatabase();
    operator = await superAdmin(db);
  });
  afterAll(() => db.close());

  it('keeps the month that was paid, then renews the quota every month', async () => {
    const company = await paying('Cortesía S.A.');
    at('2026-11-20');
    await complimentary(company, true);
    await run();
    const paid = { plan: 'STARTER', start: '2026-11-10', end: '2026-12-10' };
    expect(await subscriptions(company)).toEqual(both(paid));

    // The day before the end a renewal would be open; a complimentary company has none.
    at('2026-12-09');
    await run();
    expect(await subscriptions(company)).toEqual(both(paid));
    expect(await openPayments(company)).toBe(0);

    at('2026-12-10');
    await run();
    expect(await subscriptions(company)).toEqual(
      both({ plan: 'STARTER', status: 'ACTIVE', start: '2026-12-10', end: null }),
    );
    // Months later, the count is still a month's, on the same day.
    at('2027-03-15');
    await run();
    expect(await quotaUsage(await actor(company), db)).toMatchObject({
      start: '2027-03-10',
      end: '2027-04-10',
    });

    // Taken away then, it isn't dunned for the old date: it chooses and pays for a plan again.
    await complimentary(company, false);
    expect(await subscriptions(company)).toEqual(both({ plan: 'FREE', end: null }));
    await run();
    expect((await actor(company)).standing).toBe('GOOD');
    expect(await openPayments(company)).toBe(0);
  });

  it('gives back what is left of the paid month when it is taken away in time', async () => {
    const company = await paying('Ida y Vuelta S.A.');
    at('2026-11-20');
    await complimentary(company, true);
    at('2026-11-25');
    await complimentary(company, false);
    expect(await subscriptions(company)).toEqual(both({ plan: 'STARTER', end: '2026-12-10' }));
    // Billed again, so its renewal opens as any other's.
    at('2026-12-03');
    await run();
    expect(await openPayments(company)).toBe(1);
  });

  it('unblocks a past due company at once, and drops the renewal it owed', async () => {
    const company = await paying('Vencida S.A.');
    for (const day of ['2026-12-03', '2026-12-10', '2026-12-17']) {
      at(day);
      await run();
    }
    expect((await actor(company)).standing).toBe('PAST_DUE');
    at('2026-12-20');
    await complimentary(company, true);
    expect((await actor(company)).standing).toBe('GOOD');
    expect((await actor(company, company.org.twinTenantId)).standing).toBe('GOOD');
    expect(await openPayments(company)).toBe(0);
    expect(await subscriptions(company)).toEqual(
      both({ plan: 'STARTER', status: 'ACTIVE', start: '2026-12-10', end: null }),
    );
  });
});
