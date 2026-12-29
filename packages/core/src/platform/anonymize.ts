import type { Database, Tx } from '@comprobify/db';
import { z } from 'zod';
import { recordAudit } from '../audit';
import { documentsNamingBuyer } from '../documents';
import { assertSuperAdmin } from '../identity';
import { DomainError, type PlatformActor } from '../kernel';
import {
  ANONYMIZED_NAME,
  anonymizeParties,
  PARTY_KINDS,
  partiesByIdentification,
  type PartyEntry,
} from '../parties';
import { companyRow } from '../tenancy';

// ADR-083: a company asks support to anonymize one of its clients or providers (privacy policy,
// DPA). The operator finds it by identification in the company and its test copy, and
// anonymizes both, unless the company's documents still name it.
export const anonymizePartyInput = z.object({
  realTenantId: z.uuid(),
  kind: z.enum(PARTY_KINDS),
  identification: z.string().trim().min(3).max(20),
});

export type PartyToAnonymize = {
  entries: (PartyEntry & { testCopy: boolean })[];
  // Documents of the real company that name it, other than those SRI refused for good.
  documents: number;
};

async function find(
  tx: Tx['db'],
  input: z.output<typeof anonymizePartyInput>,
): Promise<PartyToAnonymize> {
  const company = await companyRow(tx, input.realTenantId);
  const tenants = [company.realTenantId, company.twinTenantId];
  const entries = await partiesByIdentification(tx, input.kind, tenants, input.identification);
  const documents =
    input.kind === 'CLIENT'
      ? await documentsNamingBuyer(tx, company.realTenantId, {
          clientIds: entries
            .filter((entry) => entry.tenantId === company.realTenantId)
            .map((entry) => entry.id),
          identification: input.identification,
        })
      : 0;
  return {
    entries: entries.map((entry) => ({
      ...entry,
      testCopy: entry.tenantId !== company.realTenantId,
    })),
    documents,
  };
}

// What the confirmation shows; reading it is not logged, as nothing changes.
export async function findPartyToAnonymize(
  actor: PlatformActor,
  db: Database,
  raw: z.input<typeof anonymizePartyInput>,
): Promise<PartyToAnonymize> {
  await assertSuperAdmin(db.identity, actor);
  const input = anonymizePartyInput.parse(raw);
  return db.withSystem('super admin: find a client or provider to anonymize', ({ db: tx }) =>
    find(tx, input),
  );
}

export async function anonymizeParty(
  actor: PlatformActor,
  db: Database,
  raw: z.input<typeof anonymizePartyInput>,
): Promise<void> {
  await assertSuperAdmin(db.identity, actor);
  const input = anonymizePartyInput.parse(raw);
  await db.withSystem('super admin: anonymize a client or provider on request', async (tx) => {
    const found = await find(tx.db, input);
    if (found.entries.length === 0)
      throw new DomainError('NOT_FOUND', 'No entry has that identification');
    if (found.documents > 0)
      throw new DomainError('PARTY_ON_DOCUMENTS', 'Documents still name this entry', {
        documents: found.documents,
      });
    const logEntries = await anonymizeParties(tx, input.kind, found.entries, actor.clock.now());
    await recordAudit(tx.db, {
      tenantId: input.realTenantId,
      actorUserId: actor.userId,
      action: input.kind === 'CLIENT' ? 'client.anonymized' : 'provider.anonymized',
      details: {
        label: ANONYMIZED_NAME,
        entries: found.entries.length,
        logEntries,
      },
    });
  });
}
