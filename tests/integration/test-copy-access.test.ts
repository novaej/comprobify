import { randomUUID } from 'node:crypto';
import {
  createOrganization,
  fixedClock,
  listOrganizations,
  resolveActor,
  setTestCopyAccess,
  switchOrganization,
  type CreatedOrganization,
} from '@comprobify/core';
import { testRuc } from '@comprobify/core/testing';
import { and, eq, schema, type Database } from '@comprobify/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDatabase } from './helpers';

// ADR-084: after go-live, Pruebas is for owners, admins and the members they open it to.
describe('who may work in Pruebas', () => {
  const clock = fixedClock('2026-12-29T15:00:00Z');
  let db: Database;
  let org: CreatedOrganization;
  let ownerId: string;

  const newUser = async () => {
    const [user] = await db.identity
      .insert(schema.users)
      .values({ name: 'User', email: `tc.${randomUUID()}@example.com`, emailVerified: true })
      .returning({ id: schema.users.id });
    return user!.id;
  };
  // A member in the company and its twin, as an accepted invitation leaves them.
  const member = async (role: 'ADMIN' | 'SALES') => {
    const userId = await newUser();
    await db.withSystem('test: a member', ({ db: tx }) =>
      tx.insert(schema.memberships).values([
        { tenantId: org.realTenantId, userId, role },
        { tenantId: org.twinTenantId, userId, role },
      ]),
    );
    return userId;
  };
  const twinActor = (userId: string) =>
    resolveActor(db, { userId, tenantId: org.twinTenantId, clock });
  const entryOf = async (userId: string) =>
    (await listOrganizations(db, userId)).find((entry) => entry.realTenantId === org.realTenantId)!;

  beforeAll(async () => {
    db = appDatabase();
    ownerId = await newUser();
    const ruc = testRuc();
    org = await createOrganization(
      db,
      {
        ownerUserId: ownerId,
        ruc,
        legalName: `Copia ${ruc}`,
        tradeName: null,
        mainAddress: 'Quito',
        branch: { code: '001', name: 'Matriz', address: null },
        issuePointCode: '001',
      },
      { clock },
    );
  });

  afterAll(() => db.close());

  it('lets everyone work in Pruebas before go-live', async () => {
    const sales = await member('SALES');
    expect((await entryOf(sales)).testCopy).toBe(true);
    await expect(twinActor(sales)).resolves.toMatchObject({ tenantMode: 'TEST' });
  });

  it('keeps a role without it on Producción after go-live, until an admin opens it', async () => {
    const sales = await member('SALES');
    const admin = await member('ADMIN');
    await db.withSystem('test: the company goes live', ({ db: tx }) =>
      tx
        .update(schema.tenants)
        .set({ liveAt: clock.now() })
        .where(eq(schema.tenants.id, org.realTenantId)),
    );

    expect((await entryOf(sales)).testCopy).toBe(false);
    await expect(twinActor(sales)).rejects.toMatchObject({ code: 'TEST_COPY_NOT_ALLOWED' });
    await expect(
      switchOrganization(db, {
        userId: sales,
        sessionId: randomUUID(),
        tenantId: org.twinTenantId,
      }),
    ).rejects.toMatchObject({ code: 'TEST_COPY_NOT_ALLOWED' });
    // Owners and admins keep it by their role.
    await expect(twinActor(admin)).resolves.toMatchObject({ tenantMode: 'TEST' });
    await expect(twinActor(ownerId)).resolves.toMatchObject({ tenantMode: 'TEST' });

    const owner = await resolveActor(db, { userId: ownerId, tenantId: org.realTenantId, clock });
    await setTestCopyAccess(owner, db, { userId: sales, allowed: true });
    expect((await entryOf(sales)).testCopy).toBe(true);
    await expect(twinActor(sales)).resolves.toMatchObject({ tenantMode: 'TEST' });
    const mirrored = await db.withSystem('test: read the memberships', ({ db: tx }) =>
      tx
        .select({ access: schema.memberships.testCopyAccess })
        .from(schema.memberships)
        .where(eq(schema.memberships.userId, sales)),
    );
    expect(mirrored).toEqual([{ access: true }, { access: true }]);

    await setTestCopyAccess(owner, db, { userId: sales, allowed: false });
    await expect(twinActor(sales)).rejects.toMatchObject({ code: 'TEST_COPY_NOT_ALLOWED' });
    const events = await db.withSystem('test: read the log', ({ db: tx }) =>
      tx
        .select({ details: schema.auditEvents.details })
        .from(schema.auditEvents)
        .where(
          and(
            eq(schema.auditEvents.tenantId, org.realTenantId),
            eq(schema.auditEvents.action, 'member.test_copy_access_changed'),
          ),
        ),
    );
    expect(events.map((event) => event.details)).toEqual([{ allowed: true }, { allowed: false }]);
  });

  it('refuses it for the owner and for oneself, and to roles that can’t manage users', async () => {
    const owner = await resolveActor(db, { userId: ownerId, tenantId: org.realTenantId, clock });
    await expect(
      setTestCopyAccess(owner, db, { userId: ownerId, allowed: true }),
    ).rejects.toMatchObject({ code: 'OWNER_PROTECTED' });
    const sales = await member('SALES');
    const salesActor = await resolveActor(db, { userId: sales, tenantId: org.realTenantId, clock });
    await expect(
      setTestCopyAccess(salesActor, db, { userId: sales, allowed: true }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
