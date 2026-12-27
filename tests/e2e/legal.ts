import { createDatabase } from '@comprobify/db';

// ADR-076: the migrate step leaves the repo's legal texts as drafts. The flows that accept them
// or read them publicly need them published, as the super admin would from the platform area,
// which needs two-step verification the suite only turns on later. A draft the same as the
// published text stays a draft.
export async function publishLegalTexts(): Promise<void> {
  const silent = { debug() {}, info() {}, warn() {}, error() {}, child: () => silent };
  const db = createDatabase({
    connectionString: process.env.MIGRATION_DATABASE_URL!,
    logger: silent,
    role: 'owner',
  });
  try {
    await db.withSystem('e2e: publish the legal texts', ({ executeSql }) =>
      executeSql(
        `UPDATE agreement_templates d SET status = 'PUBLISHED', published_at = now()
         WHERE d.status = 'DRAFT' AND NOT EXISTS (
           SELECT 1 FROM agreement_templates p
           WHERE p.document_type = d.document_type AND p.status = 'PUBLISHED'
             AND p.content_hash = d.content_hash
         )`,
      ),
    );
  } finally {
    await db.close();
  }
}

// A new draft of the privacy policy, for the platform's publish screen to publish. As the owner,
// like the migrate step: the app can't add a text.
export async function draftPrivacyChange(): Promise<void> {
  const silent = { debug() {}, info() {}, warn() {}, error() {}, child: () => silent };
  const db = createDatabase({
    connectionString: process.env.MIGRATION_DATABASE_URL!,
    logger: silent,
    role: 'owner',
  });
  try {
    await db.withSystem('e2e: draft a privacy policy change', ({ executeSql }) =>
      executeSql(
        `INSERT INTO agreement_templates (document_type, version, content_markdown, content_hash)
         SELECT 'PRIVACY', max(version) + 1,
                (array_agg(content_markdown ORDER BY version DESC))[1] || E'\\n\\nCambio de prueba.',
                'e2e-' || gen_random_uuid()
         FROM agreement_templates WHERE document_type = 'PRIVACY'
           AND NOT EXISTS (SELECT 1 FROM agreement_templates WHERE document_type = 'PRIVACY' AND status = 'DRAFT')`,
      ),
    );
  } finally {
    await db.close();
  }
}
