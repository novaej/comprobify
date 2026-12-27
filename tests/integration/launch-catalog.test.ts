import {
  applyLaunchCatalog,
  LAUNCH_PLANS,
  platformActorByEmail,
  publicPricing,
  systemClock,
} from '@comprobify/core';
import { eq, inOneTransaction, schema } from '@comprobify/db';
import { describe, expect, it } from 'vitest';
import { appDatabase, appUrl, superAdmin, testLogger } from './helpers';

// `pnpm catalog:apply`: the test database keeps its placeholders, so the run is never committed.
describe('the launch catalog', () => {
  it('brings the plans and prices to it, and a second run finds nothing to change', async () => {
    const setup = appDatabase();
    const operator = await superAdmin(setup);
    const [user] = await setup.identity
      .select({ email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, operator.userId));
    await setup.close();
    const queued: string[] = [];
    const notice = {
      appUrl: 'https://app.test',
      jobs: {
        enqueue: (_tx: unknown, queue: string) => {
          queued.push(queue);
          return Promise.resolve(null);
        },
      },
    };

    await inOneTransaction(
      { connectionString: appUrl, logger: testLogger(), commit: false },
      async (db) => {
        const actor = await platformActorByEmail(db.identity, user!.email, systemClock);
        const first = await applyLaunchCatalog(actor, db, notice);
        expect(first.length).toBeGreaterThan(0);
        expect(first.some((change) => change.kind === 'MISSING_PLAN')).toBe(false);
        await expect(applyLaunchCatalog(actor, db, notice)).resolves.toEqual([]);

        const pricing = await publicPricing(db, new Date());
        const starter = pricing.plans.find((plan) => plan.key === 'STARTER')!;
        const launch = LAUNCH_PLANS.find((plan) => plan.key === 'STARTER')!;
        expect(starter.monthly).toBe(launch.price);
        expect(starter.limits.documents).toBe(launch.limits.DOCUMENT_QUOTA);
        expect(starter.modules.map((module) => module.key)).toEqual(
          expect.arrayContaining(['CREDIT_NOTES', 'DELIVERY_GUIDES', 'BRANDING']),
        );
      },
    );
  });
});
