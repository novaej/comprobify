import { and, eq, inArray, schema, sql, type Tx } from '@comprobify/db';
import { DomainError } from '../kernel';

// ADR-083: on request, through the operator, a client or provider loses its name, identification
// and contact details. Each function runs in the caller's system-context transaction, over the
// company and its test copy.
export const PARTY_KINDS = ['CLIENT', 'PROVIDER'] as const;
export type PartyKind = (typeof PARTY_KINDS)[number];

export type PartyEntry = {
  tenantId: string;
  id: string;
  idType: string;
  identification: string;
  name: string;
  active: boolean;
  anonymizedAt: Date | null;
};

const tableOf = (kind: PartyKind) => (kind === 'CLIENT' ? schema.clients : schema.providers);
const prefixOf = (kind: PartyKind) => (kind === 'CLIENT' ? 'client' : 'provider');

// What an anonymized entry reads as. The identification stays unique per company, as the table
// asks, and names no one.
export const ANONYMIZED_NAME = 'Anonimizado';
const anonymousIdentification = (id: string) => `ANON-${id.replaceAll('-', '')}`;

export async function partiesByIdentification(
  tx: Tx['db'],
  kind: PartyKind,
  tenantIds: string[],
  identification: string,
): Promise<PartyEntry[]> {
  const table = tableOf(kind);
  return tx
    .select({
      tenantId: table.tenantId,
      id: table.id,
      idType: table.idType,
      identification: table.identification,
      name: table.name,
      active: table.active,
      anonymizedAt: table.anonymizedAt,
    })
    .from(table)
    .where(and(inArray(table.tenantId, tenantIds), eq(table.identification, identification)));
}

// Empties the entries and, through app_anonymize_audit_labels, the activity log's labels that name
// them. Returns how many log entries changed.
export async function anonymizeParties(
  tx: Tx,
  kind: PartyKind,
  entries: PartyEntry[],
  now: Date,
): Promise<number> {
  const table = tableOf(kind);
  const prefix = prefixOf(kind);
  const actions = [`${prefix}.created`, `${prefix}.updated`, `${prefix}.active_changed`];
  let labels = 0;
  for (const entry of entries) {
    if (entry.anonymizedAt) throw new DomainError('ALREADY_ANONYMIZED', 'Already anonymized');
    const identification = anonymousIdentification(entry.id);
    await tx.db
      .update(table)
      .set({
        identification,
        name: ANONYMIZED_NAME,
        emails: [],
        phone: null,
        address: null,
        active: false,
        anonymizedAt: now,
        updatedAt: sql`now()`,
      })
      .where(and(eq(table.tenantId, entry.tenantId), eq(table.id, entry.id)));
    const { rows } = await tx.executeSql<{ changed: number }>(
      'SELECT app_anonymize_audit_labels($1::uuid, $2::text[], $3, $4) AS changed',
      [entry.tenantId, actions, entry.identification, `${identification} · ${ANONYMIZED_NAME}`],
    );
    labels += rows[0]?.changed ?? 0;
  }
  return labels;
}

// Edits and reactivation are refused once anonymized: it is no one now.
export function refuseAnonymized(entry: { anonymizedAt: Date | null } | undefined): void {
  if (entry?.anonymizedAt)
    throw new DomainError('ANONYMIZED', 'This entry was anonymized and can no longer change');
}
