import { createHash, randomUUID } from 'node:crypto';
import {
  acceptAgreements,
  agreementStatus,
  companyAgreement,
  createOrganization,
  fixedClock,
  goLive,
  listAuditEvents,
  getAgreementTemplate,
  listAgreementTemplates,
  personalize,
  publicAgreement,
  publishAgreementTemplate,
  resolveActor,
  syncAgreementDrafts,
  type ActorContext,
  type CreatedOrganization,
  type PlatformActor,
} from '@comprobify/core';
import { testRuc } from '@comprobify/core/testing';
import { agreementTemplateStatusTriggerBody, schema, type Database } from '@comprobify/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDatabase, asOwner, ownerDatabase, superAdmin } from './helpers';

const parties = {
  operator: {
    name: 'Operadora Prueba',
    ruc: '1712345678001',
    address: 'Quito',
    supportEmail: 'soporte@example.com',
  },
};

// FR-ONB-8, FR-ONB-5.
describe('legal agreements', () => {
  const clock = fixedClock(new Date().toISOString());
  let db: Database;
  let org: CreatedOrganization;
  let ruc: string;
  let ownerCtx: ActorContext;
  let operator: PlatformActor;

  beforeAll(async () => {
    db = appDatabase();
    const [owner] = await db.identity
      .insert(schema.users)
      .values({ name: 'Owner', email: `ag.${randomUUID()}@example.com`, emailVerified: true })
      .returning({ id: schema.users.id });
    ruc = testRuc();
    org = await createOrganization(db, {
      ownerUserId: owner!.id,
      ruc,
      legalName: 'Theta Cía. Ltda.',
      tradeName: null,
      mainAddress: 'Ambato',
      branch: { code: '001', name: 'Matriz', address: null },
      issuePointCode: '001',
    });
    ownerCtx = await resolveActor(db, { userId: owner!.id, tenantId: org.twinTenantId, clock });
    operator = await superAdmin(db);
  });

  afterAll(() => db.close());

  it('shows companies the published texts only, which never change again', async () => {
    const status = await agreementStatus(ownerCtx, db);
    expect(status.map((row) => row.type).sort()).toEqual(['DPA', 'PRIVACY', 'TERMS']);
    expect(status.every((row) => !row.accepted)).toBe(true);
    // Outside system context nothing is written; inside it, a published version is frozen.
    await expect(
      db.withTenant({ tenantId: org.realTenantId }, ({ executeSql }) =>
        executeSql(`UPDATE agreement_templates SET content_markdown = 'x'`),
      ),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      db.withSystem('test: rewrite a published text', ({ executeSql }) =>
        executeSql(
          `UPDATE agreement_templates SET content_markdown = 'x' WHERE status = 'PUBLISHED'`,
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
    const { rows } = await db.withSystem('test: read the trigger', ({ executeSql }) =>
      executeSql(
        `SELECT prosrc FROM pg_proc WHERE proname = 'app_agreement_template_status_check'`,
      ),
    );
    expect((rows[0] as { prosrc: string }).prosrc).toContain(agreementTemplateStatusTriggerBody());
  });

  it('keeps the repo text as a draft nobody sees until the super admin publishes it', async () => {
    const owner = ownerDatabase();
    // The repo's texts are published by the setup: nothing to draft.
    await expect(syncAgreementDrafts(owner)).resolves.toEqual([]);
    await owner.close();
    const published = await publicAgreement(db, 'PRIVACY', parties);
    expect(published?.markdown).toContain('Operadora Prueba');
    expect((await listAgreementTemplates(operator, db)).every((row) => !row.draft)).toBe(true);
    await expect(publishAgreementTemplate(operator, db, 'PRIVACY')).rejects.toMatchObject({
      code: 'AGREEMENT_NO_DRAFT',
    });
    await expect(publishAgreementTemplate(ownerCtx as never, db, 'PRIVACY')).rejects.toThrow();
  });

  it('personalizes every placeholder, and refuses an unknown one', () => {
    expect(
      personalize('{{cliente.ruc}} / {{operador.nombre}}', parties, { legalName: 'A', ruc: '1' }),
    ).toBe('1 / Operadora Prueba');
    expect(() => personalize('{{otro.campo}}', parties, { legalName: 'A', ruc: '1' })).toThrow(
      /Unknown placeholder/,
    );
  });

  it('lets only the owner accept', async () => {
    const admin = {
      ...ownerCtx,
      permissions: ownerCtx.permissions.filter((p) => p !== 'organization.accept_agreements'),
    };
    await expect(
      acceptAgreements(admin, db, { ipAddress: null, userAgent: null }, parties),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('keeps go-live closed until the company accepts, when agreements are on', async () => {
    await expect(goLive(ownerCtx, db, { requireAgreements: true })).rejects.toMatchObject({
      code: 'AGREEMENTS_PENDING',
    });
  });

  it('records the exact personalized copy, who accepted it and from where, once', async () => {
    await acceptAgreements(
      ownerCtx,
      db,
      { ipAddress: '203.0.113.5', userAgent: 'Test Browser' },
      parties,
    );
    await acceptAgreements(
      ownerCtx,
      db,
      { ipAddress: '203.0.113.5', userAgent: 'Test Browser' },
      parties,
    );

    const rows = await db.withTenant({ tenantId: org.realTenantId }, ({ db: tx }) =>
      tx.select().from(schema.agreementAcceptances),
    );
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row).toMatchObject({ ipAddress: '203.0.113.5', userAgent: 'Test Browser' });
      expect(row.contentMarkdown).not.toContain('{{');
      expect(row.contentHash).toBe(createHash('sha256').update(row.contentMarkdown).digest('hex'));
    }
    expect(rows.find((row) => row.documentType === 'DPA')!.contentMarkdown).toContain(ruc);

    // The current version of each text, whatever earlier test runs published.
    const status = await agreementStatus(ownerCtx, db);
    expect(status.every((row) => row.accepted)).toBe(true);
    for (const row of rows) {
      expect(row.version).toBe(status.find((entry) => entry.type === row.documentType)!.version);
    }
    const copy = await companyAgreement(ownerCtx, db, 'DPA', parties);
    expect(copy?.markdown).toContain('Theta Cía. Ltda.');

    const events = (await listAuditEvents({ ...ownerCtx, tenantId: org.realTenantId }, db)).filter(
      (event) => event.action === 'agreements.accepted',
    );
    expect(events).toHaveLength(1);
  });

  it('cannot change an acceptance', async () => {
    await expect(
      db.withTenant({ tenantId: org.realTenantId }, ({ executeSql }) =>
        executeSql(`UPDATE agreement_acceptances SET ip_address = 'forged'`),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('opens go-live once accepted', async () => {
    await expect(goLive(ownerCtx, db, { requireAgreements: true })).resolves.toEqual({
      realTenantId: org.realTenantId,
      copied: null,
    });
  });

  it('asks again once a new version is published, and not while it is a draft', async () => {
    const before = (await agreementStatus(ownerCtx, db)).find((row) => row.type === 'TERMS')!;
    await asOwner(async (owner) => {
      await owner.query(`SELECT set_config('app.rls_system', 'on', false)`);
      await owner.query(
        `INSERT INTO agreement_templates (document_type, version, content_markdown, content_hash)
         SELECT 'TERMS', max(version) + 1, 'Nuevos términos para {{cliente.razonSocial}}', 'test-' || gen_random_uuid()
         FROM agreement_templates WHERE document_type = 'TERMS'`,
      );
    });
    // A draft: companies still see the version they accepted, and can't accept the draft.
    expect((await agreementStatus(ownerCtx, db)).find((row) => row.type === 'TERMS')).toMatchObject(
      { version: before.version, accepted: true },
    );
    const detail = await getAgreementTemplate(operator, db, 'TERMS');
    expect(detail.draft?.version).toBe(before.version + 1);
    expect(detail.draftMarkdown).toContain('Nuevos términos');
    await expect(
      db.withSystem('test: accept a draft', ({ executeSql }) =>
        executeSql(
          `INSERT INTO agreement_acceptances (tenant_id, template_id, document_type, version, content_markdown, content_hash, accepted_by)
           SELECT $1, id, document_type, version, 'x', 'x', $2 FROM agreement_templates
           WHERE document_type = 'TERMS' AND status = 'DRAFT'`,
          [org.realTenantId, ownerCtx.userId],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });

    await expect(publishAgreementTemplate(operator, db, 'TERMS')).resolves.toEqual({
      version: before.version + 1,
    });
    const terms = (await agreementStatus(ownerCtx, db)).find((row) => row.type === 'TERMS');
    expect(terms).toMatchObject({ version: before.version + 1, accepted: false });

    // Put the repo's text back as the latest, as the migrate step and the super admin would.
    const owner = ownerDatabase();
    await expect(syncAgreementDrafts(owner)).resolves.toEqual(['TERMS']);
    await owner.close();
    await publishAgreementTemplate(operator, db, 'TERMS');
  });
});
