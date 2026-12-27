import { sql } from 'drizzle-orm';
import {
  check,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { oneOf, transitionTriggerBody } from './checks';
import { users } from './identity';
import { tenants } from './tenancy';

export const AGREEMENT_TYPES = ['TERMS', 'PRIVACY', 'DPA'] as const;

// ADR-076: the text in the repo is a draft, which the migrate step keeps in step with it. Only
// the super admin's publishing makes it a version companies accept and the public site shows,
// and a published version never changes again.
export const AGREEMENT_TEMPLATE_STATUSES = ['DRAFT', 'PUBLISHED'] as const;
export type AgreementTemplateStatus = (typeof AGREEMENT_TEMPLATE_STATUSES)[number];
export const AGREEMENT_TEMPLATE_TRANSITIONS: Record<
  AgreementTemplateStatus,
  readonly AgreementTemplateStatus[]
> = {
  DRAFT: ['PUBLISHED'],
  PUBLISHED: [],
};

// The trigger that enforces AGREEMENT_TEMPLATE_TRANSITIONS; migration 0091 holds its output.
export const agreementTemplateStatusTriggerBody = (): string =>
  transitionTriggerBody(
    'Agreement template',
    AGREEMENT_TEMPLATE_STATUSES,
    AGREEMENT_TEMPLATE_TRANSITIONS,
  );

// FR-ONB-8. Platform data, no tenant_id, written in system context only.
export const agreementTemplates = pgTable(
  'agreement_templates',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    documentType: text('document_type', { enum: AGREEMENT_TYPES }).notNull(),
    // A draft carries the number it will have once published.
    version: integer('version').notNull(),
    status: text('status', { enum: AGREEMENT_TEMPLATE_STATUSES }).default('DRAFT').notNull(),
    contentMarkdown: text('content_markdown').notNull(),
    contentHash: text('content_hash').notNull(),
    // When the migrate step last wrote the draft's text.
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    publishedBy: uuid('published_by').references(() => users.id),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (table) => [
    unique('agreement_templates_type_version_unique').on(table.documentType, table.version),
    uniqueIndex('agreement_templates_one_draft')
      .on(table.documentType)
      .where(sql`status = 'DRAFT'`),
    check('agreement_templates_type_check', oneOf('document_type', AGREEMENT_TYPES)),
    check('agreement_templates_status_check', oneOf('status', AGREEMENT_TEMPLATE_STATUSES)),
    check('agreement_templates_version_check', sql`version >= 1`),
    check(
      'agreement_templates_published_check',
      sql`(status = 'PUBLISHED') = (published_at IS NOT NULL)`,
    ),
  ],
);

// One row per accepted version, append-only: the exact personalized text the company
// accepted, and who accepted it from where (legal evidence).
export const agreementAcceptances = pgTable(
  'agreement_acceptances',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`uuidv7()`),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    templateId: uuid('template_id')
      .notNull()
      .references(() => agreementTemplates.id),
    documentType: text('document_type', { enum: AGREEMENT_TYPES }).notNull(),
    version: integer('version').notNull(),
    contentMarkdown: text('content_markdown').notNull(),
    contentHash: text('content_hash').notNull(),
    acceptedBy: uuid('accepted_by')
      .notNull()
      .references(() => users.id),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).defaultNow().notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
  },
  (table) => [
    unique('agreement_acceptances_tenant_template_unique').on(table.tenantId, table.templateId),
    check('agreement_acceptances_type_check', oneOf('document_type', AGREEMENT_TYPES)),
  ],
);
