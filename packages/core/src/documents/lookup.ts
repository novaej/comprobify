import { and, count, eq, inArray, ne, or, schema, type Database, type Tx } from '@comprobify/db';
import { z } from 'zod';
import { requirePermission, type ActorContext } from '../kernel';

// FR-DOC-6: a key a document had before a re-issue or correction still finds it.
export async function findByAccessKey(
  ctx: ActorContext,
  db: Database,
  key: string,
): Promise<{ documentId: string; current: boolean } | null> {
  requirePermission(ctx, 'documents.read');
  const accessKey = z
    .string()
    .regex(/^\d{49}$/)
    .parse(key);
  return db.withTenant({ tenantId: ctx.tenantId }, async ({ db: tx }) => {
    const [current] = await tx
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(eq(schema.documents.accessKey, accessKey));
    if (current) return { documentId: current.id, current: true };
    const [previous] = await tx
      .select({ id: schema.documentReissues.documentId })
      .from(schema.documentReissues)
      .where(eq(schema.documentReissues.previousAccessKey, accessKey));
    return previous ? { documentId: previous.id, current: false } : null;
  });
}

export type InvoiceByKey = {
  id: string;
  documentType: string;
  status: string;
  buyerIdentification: string;
  total: string;
};

// FR-BILL-4: the operator's invoice for a payment, found by its access key in the caller's
// system-context transaction, whichever company issued it.
export async function documentByAccessKey(tx: Tx['db'], key: string): Promise<InvoiceByKey | null> {
  const accessKey = z
    .string()
    .regex(/^\d{49}$/)
    .parse(key);
  const { documents } = schema;
  const [row] = await tx
    .select({
      id: documents.id,
      documentType: documents.documentType,
      status: documents.status,
      buyerIdentification: documents.buyerIdentification,
      total: documents.total,
    })
    .from(documents)
    .where(eq(documents.accessKey, accessKey));
  return row ?? null;
}

// ADR-055: for the worker's mock SRI only, which forgets on a restart what it received. The signed
// XML of a document SRI received and hasn't answered, whichever company issued it.
export async function receivedSignedXml(db: Database, key: string): Promise<string | null> {
  const { documents } = schema;
  const [row] = await db.withSystem('mock SRI: recall a document it received', ({ db: tx }) =>
    tx
      .select({ signedXml: documents.signedXml })
      .from(documents)
      .where(and(eq(documents.accessKey, key), eq(documents.status, 'RECEIVED'))),
  );
  return row?.signedXml ?? null;
}

// ADR-083: the company's documents a buyer is on, by its client entries or its identification,
// except those SRI refused for good. Read in the caller's system-context transaction.
export async function documentsNamingBuyer(
  tx: Tx['db'],
  tenantId: string,
  buyer: { clientIds: string[]; identification: string },
): Promise<number> {
  const { documents } = schema;
  const named =
    buyer.clientIds.length > 0
      ? or(
          inArray(documents.clientId, buyer.clientIds),
          eq(documents.buyerIdentification, buyer.identification),
        )
      : eq(documents.buyerIdentification, buyer.identification);
  const [row] = await tx
    .select({ count: count() })
    .from(documents)
    .where(and(eq(documents.tenantId, tenantId), ne(documents.status, 'NOT_AUTHORIZED'), named));
  return row?.count ?? 0;
}
