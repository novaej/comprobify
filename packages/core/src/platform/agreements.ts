import { and, AGREEMENT_TYPES, desc, eq, schema, sql, type Database } from '@comprobify/db';
import { z } from 'zod';
import type { AgreementType } from '../agreements';
import { recordPlatformAudit } from '../audit';
import { assertSuperAdmin } from '../identity';
import { DomainError, type PlatformActor } from '../kernel';

// FR-ONB-8 (ADR-076): the super admin publishes the legal texts. The repo's text is the draft the
// migrate step keeps; publishing makes it the version companies accept and the public site shows.

const agreementType = z.enum(AGREEMENT_TYPES);

type Published = { version: number; publishedAt: Date; publishedBy: string | null };
type Draft = { version: number; updatedAt: Date };

export type AgreementTemplateSummary = {
  type: AgreementType;
  published: Published | null;
  draft: Draft | null;
};

export type AgreementTemplateDetail = AgreementTemplateSummary & {
  // Markdown with its placeholders, as written in the repo.
  publishedMarkdown: string | null;
  draftMarkdown: string | null;
};

async function readTemplates(db: Database, reason: string, type?: AgreementType) {
  return db.withSystem(reason, async ({ db: tx }) => {
    const { agreementTemplates, users } = schema;
    return tx
      .select({ row: agreementTemplates, publishedBy: users.name })
      .from(agreementTemplates)
      .leftJoin(users, eq(users.id, agreementTemplates.publishedBy))
      .where(type ? eq(agreementTemplates.documentType, type) : undefined)
      .orderBy(desc(agreementTemplates.version));
  });
}

type Rows = Awaited<ReturnType<typeof readTemplates>>;

function summarize(type: AgreementType, rows: Rows) {
  const mine = rows.filter((entry) => entry.row.documentType === type);
  const published = mine.find((entry) => entry.row.status === 'PUBLISHED');
  const draft = mine.find((entry) => entry.row.status === 'DRAFT')?.row;
  // A draft the same as the published text leaves nothing to publish.
  const pending = draft && draft.contentHash !== published?.row.contentHash ? draft : undefined;
  return {
    type,
    published: published?.row.publishedAt
      ? {
          version: published.row.version,
          publishedAt: published.row.publishedAt,
          publishedBy: published.publishedBy,
        }
      : null,
    draft: pending ? { version: pending.version, updatedAt: pending.updatedAt } : null,
    publishedMarkdown: published?.row.contentMarkdown ?? null,
    draftMarkdown: pending?.contentMarkdown ?? null,
  };
}

export async function listAgreementTemplates(
  actor: PlatformActor,
  db: Database,
): Promise<AgreementTemplateSummary[]> {
  await assertSuperAdmin(db.identity, actor);
  const rows = await readTemplates(db, 'super admin: list legal texts');
  return AGREEMENT_TYPES.map((type) => {
    const { published, draft } = summarize(type, rows);
    return { type, published, draft };
  });
}

export async function getAgreementTemplate(
  actor: PlatformActor,
  db: Database,
  raw: AgreementType,
): Promise<AgreementTemplateDetail> {
  await assertSuperAdmin(db.identity, actor);
  const type = agreementType.parse(raw);
  return summarize(type, await readTemplates(db, 'super admin: read a legal text', type));
}

// The draft becomes the next version, frozen. With AGREEMENTS_ENABLED, every company is asked to
// accept it; the public page shows it within minutes.
export async function publishAgreementTemplate(
  actor: PlatformActor,
  db: Database,
  raw: AgreementType,
): Promise<{ version: number }> {
  await assertSuperAdmin(db.identity, actor);
  const type = agreementType.parse(raw);
  return db.withSystem('super admin: publish a legal text', async ({ db: tx }) => {
    const { agreementTemplates } = schema;
    const [draft] = await tx
      .select()
      .from(agreementTemplates)
      .where(and(eq(agreementTemplates.documentType, type), eq(agreementTemplates.status, 'DRAFT')))
      .for('update');
    if (!draft) throw new DomainError('AGREEMENT_NO_DRAFT', 'There is no draft to publish');
    const [published] = await tx
      .select({ contentHash: agreementTemplates.contentHash })
      .from(agreementTemplates)
      .where(
        and(eq(agreementTemplates.documentType, type), eq(agreementTemplates.status, 'PUBLISHED')),
      )
      .orderBy(desc(agreementTemplates.version))
      .limit(1);
    if (published?.contentHash === draft.contentHash)
      throw new DomainError('AGREEMENT_UNCHANGED', 'The draft is the version already published');
    await tx
      .update(agreementTemplates)
      .set({ status: 'PUBLISHED', publishedAt: sql`now()`, publishedBy: actor.userId })
      .where(eq(agreementTemplates.id, draft.id));
    await recordPlatformAudit(tx, {
      actorUserId: actor.userId,
      action: 'agreement.published',
      details: { type, version: draft.version },
    });
    return { version: draft.version };
  });
}
