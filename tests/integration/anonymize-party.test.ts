import { randomUUID } from 'node:crypto';
import {
  anonymizeParty,
  createClient,
  createOrganization,
  findPartyToAnonymize,
  fixedClock,
  resolveActor,
  resolvePlatformActor,
  setClientActive,
  updateClient,
  type ActorContext,
  type CreatedOrganization,
  type PlatformActor,
} from '@comprobify/core';
import { testRuc } from '@comprobify/core/testing';
import { and, eq, schema, type Database } from '@comprobify/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDatabase, insertTestDocument } from './helpers';

// ADR-083: the operator anonymizes a client or provider a company asked about, in the company
// and its test copy, and the activity log stops naming it.
describe('anonymizing a client or provider', () => {
  const clock = fixedClock('2026-12-29T15:00:00Z');
  let db: Database;
  let operator: PlatformActor;
  let org: CreatedOrganization;
  let real: ActorContext;
  let twin: ActorContext;

  const newUser = async (isSuperAdmin = false) => {
    const [user] = await db.identity
      .insert(schema.users)
      .values({
        name: 'User',
        email: `an.${randomUUID()}@example.com`,
        emailVerified: true,
        isSuperAdmin,
      })
      .returning({ id: schema.users.id });
    return user!.id;
  };
  // A passport: any letters and digits, so no check digit to compute.
  const passport = () => `P${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`;
  const client = (identification: string) => ({
    idType: '06',
    identification,
    name: 'María López',
    emails: ['maria@example.com'],
    phone: '0991234567',
    address: 'Quito',
  });
  const labels = (tenantId: string) =>
    db.withSystem('test: read the activity labels', ({ db: tx }) =>
      tx
        .select({ action: schema.auditEvents.action, details: schema.auditEvents.details })
        .from(schema.auditEvents)
        .where(eq(schema.auditEvents.tenantId, tenantId)),
    );
  const entries = (identification: string) =>
    findPartyToAnonymize(operator, db, {
      realTenantId: org.realTenantId,
      kind: 'CLIENT',
      identification,
    });

  beforeAll(async () => {
    db = appDatabase();
    const ownerId = await newUser();
    operator = await resolvePlatformActor(db.identity, { userId: await newUser(true), clock });
    const ruc = testRuc();
    org = await createOrganization(
      db,
      {
        ownerUserId: ownerId,
        ruc,
        legalName: `Anon ${ruc}`,
        tradeName: null,
        mainAddress: 'Quito',
        branch: { code: '001', name: 'Matriz', address: null },
        issuePointCode: '001',
      },
      { clock },
    );
    real = await resolveActor(db, { userId: ownerId, tenantId: org.realTenantId, clock });
    twin = await resolveActor(db, { userId: ownerId, tenantId: org.twinTenantId, clock });
  });

  afterAll(() => db.close());

  it('anonymizes the entry in the company and its test copy, and its log labels', async () => {
    const identification = passport();
    const other = passport();
    const created = await createClient(real, db, client(identification));
    await updateClient(real, db, created.id, { ...client(identification), phone: '022345678' });
    await createClient(twin, db, client(identification));
    await createClient(real, db, { ...client(other), name: 'Otra Persona' });

    const found = await entries(identification);
    expect(found.documents).toBe(0);
    expect(found.entries.map((entry) => entry.testCopy).sort()).toEqual([false, true]);

    await anonymizeParty(operator, db, {
      realTenantId: org.realTenantId,
      kind: 'CLIENT',
      identification,
    });

    const rows = await db.withSystem('test: read the clients', ({ db: tx }) =>
      tx.select().from(schema.clients).where(eq(schema.clients.id, created.id)),
    );
    expect(rows[0]).toMatchObject({
      name: 'Anonimizado',
      identification: `ANON-${created.id.replaceAll('-', '')}`,
      emails: [],
      phone: null,
      address: null,
      active: false,
    });
    expect(rows[0]!.anonymizedAt).not.toBeNull();
    expect((await entries(identification)).entries).toEqual([]);

    // The company's log: no label names the person; the other client's still does.
    const realLabels = (await labels(org.realTenantId)).map((row) => JSON.stringify(row.details));
    expect(realLabels.some((label) => label.includes(identification))).toBe(false);
    expect(realLabels.some((label) => label.includes('María'))).toBe(false);
    expect(realLabels.some((label) => label.includes(`${other} · Otra Persona`))).toBe(true);
    const twinLabels = (await labels(org.twinTenantId)).map((row) => JSON.stringify(row.details));
    expect(twinLabels.some((label) => label.includes(identification))).toBe(false);
    expect((await labels(org.realTenantId)).map((row) => row.action)).toContain(
      'client.anonymized',
    );

    // It is no one now: the company can't edit or reactivate it.
    await expect(updateClient(real, db, created.id, client(identification))).rejects.toMatchObject({
      code: 'ANONYMIZED',
    });
    await expect(setClientActive(real, db, { id: created.id, active: true })).rejects.toMatchObject(
      { code: 'ANONYMIZED' },
    );
  });

  it('refuses while a document still names it, except one SRI refused for good', async () => {
    const identification = passport();
    await createClient(real, db, client(identification));
    const document = await insertTestDocument(db, org.realTenantId, {
      buyerIdentification: identification,
    });
    const input = { realTenantId: org.realTenantId, kind: 'CLIENT' as const, identification };
    await expect(anonymizeParty(operator, db, input)).rejects.toMatchObject({
      code: 'PARTY_ON_DOCUMENTS',
    });
    await db.withSystem('test: SRI refuses the document', async ({ db: tx }) => {
      for (const status of ['PENDING_SEND', 'RECEIVED', 'NOT_AUTHORIZED'] as const)
        await tx
          .update(schema.documents)
          .set({ status })
          .where(
            and(
              eq(schema.documents.tenantId, org.realTenantId),
              eq(schema.documents.id, document.id),
            ),
          );
    });
    await expect(anonymizeParty(operator, db, input)).resolves.toBeUndefined();
  });

  it('anonymizes a provider', async () => {
    const identification = passport();
    // Gratis has no Providers module: written straight in, as an earlier plan would have left it.
    const [provider] = await db.withSystem('test: a provider', ({ db: tx }) =>
      tx
        .insert(schema.providers)
        .values({ tenantId: org.realTenantId, ...client(identification), name: 'Juan' })
        .returning({ id: schema.providers.id }),
    );
    await anonymizeParty(operator, db, {
      realTenantId: org.realTenantId,
      kind: 'PROVIDER',
      identification,
    });
    const [row] = await db.withSystem('test: read the provider', ({ db: tx }) =>
      tx.select().from(schema.providers).where(eq(schema.providers.id, provider!.id)),
    );
    expect(row).toMatchObject({ name: 'Anonimizado', active: false, emails: [] });
  });

  it('is the operator’s alone, and the log function needs system context', async () => {
    const notOperator = { ...operator, userId: real.userId! };
    await expect(
      anonymizeParty(notOperator, db, {
        realTenantId: org.realTenantId,
        kind: 'CLIENT',
        identification: passport(),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      db.withTenant({ tenantId: org.realTenantId }, ({ executeSql }) =>
        executeSql(`SELECT app_anonymize_audit_labels($1::uuid, $2::text[], $3, $4)`, [
          org.realTenantId,
          ['client.created'],
          'P123',
          'x',
        ]),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
