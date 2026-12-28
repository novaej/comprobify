import { and, eq, schema, type Database } from '@comprobify/db';
import { z } from 'zod';
import { importDocument } from '../documents';
import {
  DomainError,
  hasFeature,
  requirePermission,
  type ActorContext,
  type Clock,
} from '../kernel';
import { createClient } from '../parties';
import { recordPayment } from '../receivables';
import { CONSUMER_FINAL_ID_TYPE, module11, readFactura, type SriClient } from '../sri';
import { companySequentials, resolveActor, setCompanySequentials } from '../tenancy';

// ADR-049: a factura the company issued outside Comprobify, such as with SRI's free
// system. SRI holds it, so it is read back from SRI by its access key and kept as read-only
// history.

export const sriInvoiceImportInput = z.object({
  accessKey: z.string().regex(/^[0-9]{49}$/, 'An access key is 49 digits'),
  // Recorded as collected in full on its issue date, as the previous system's were.
  markCollected: z.boolean(),
});

export type SriInvoiceImport = {
  documentId: string;
  accessKey: string;
  number: string;
  issueDate: string;
  buyer: string;
  total: string;
  clientCreated: boolean;
  collected: boolean;
  // The issue point's next factura number after the import, when it moved.
  nextInvoice: number | null;
};

// The member the import acts as, in the real company with that RUC.
export async function sriInvoiceActor(
  db: Database,
  input: { ruc: string; email: string; clock: Clock },
): Promise<ActorContext> {
  const [user] = await db.identity
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, input.email.trim().toLowerCase()));
  if (!user) throw new DomainError('NOT_FOUND', 'No account with that email');
  const tenants = await db.withSystem('SRI invoice import: find the company', ({ db: tx }) =>
    tx
      .select({ id: schema.tenants.id, twinOf: schema.tenants.twinOf })
      .from(schema.tenants)
      .where(eq(schema.tenants.ruc, input.ruc)),
  );
  const real = tenants.find((tenant) => tenant.twinOf === null);
  if (!real) throw new DomainError('NOT_FOUND', 'No company with that RUC');
  return resolveActor(db, { userId: user.id, tenantId: real.id, clock: input.clock });
}

export async function importSriInvoice(
  ctx: ActorContext,
  db: Database,
  sri: Pick<SriClient, 'authorization'>,
  raw: z.input<typeof sriInvoiceImportInput>,
): Promise<SriInvoiceImport> {
  requirePermission(ctx, 'documents.issue');
  requirePermission(ctx, 'organization.manage');
  const input = sriInvoiceImportInput.parse(raw);
  const key = input.accessKey;
  const refuse = (message: string): never => {
    throw new DomainError('IMPORT_DOCUMENT_INVALID', message, { accessKey: key });
  };
  if (module11(key.slice(0, 48)) !== Number(key[48]))
    refuse('The access key’s check digit is wrong');
  if (key.slice(8, 10) !== '01') refuse('Only facturas are imported');
  const ambiente = key[23] === '2' ? '2' : '1';

  const [company] = await db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
    tx
      .select({ ruc: schema.tenants.ruc, twinOf: schema.tenants.twinOf })
      .from(schema.tenants)
      .where(eq(schema.tenants.id, ctx.tenantId)),
  );
  if (company?.ruc !== key.slice(10, 23)) refuse('The factura belongs to another RUC');
  if (company!.twinOf !== null) refuse('Import into the real company, not its test copy');
  const [existing] = await db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
    tx
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(eq(schema.documents.accessKey, key)),
  );
  if (existing) refuse('That factura is already here');

  const answer = await sri.authorization(key, ambiente);
  if (answer.status !== 'AUTHORIZED')
    refuse(`SRI doesn’t hold it as authorized (${answer.status})`);
  const authorized = answer as Extract<typeof answer, { status: 'AUTHORIZED' }>;
  const factura = readFactura(authorized.authorizationXml);
  if (factura.accessKey !== key) refuse('SRI answered for another document');
  const branchCode = factura.series.slice(0, 3);
  const pointCode = factura.series.slice(3, 6);

  const point = await db.withTenant({ tenantId: ctx.tenantId }, async ({ db: tx }) => {
    const [row] = await tx
      .select({ id: schema.issuePoints.id })
      .from(schema.issuePoints)
      .innerJoin(schema.branches, eq(schema.branches.id, schema.issuePoints.branchId))
      .where(
        and(
          eq(schema.issuePoints.tenantId, ctx.tenantId),
          eq(schema.branches.code, branchCode),
          eq(schema.issuePoints.code, pointCode),
        ),
      );
    return row;
  });
  if (!point) refuse(`The company has no issue point ${branchCode}-${pointCode}`);

  const email =
    factura.additionalInfo
      .find((field) => /^(e-?mail|correo)/i.test(field.name.trim()))
      ?.value.trim()
      .toLowerCase() ?? null;
  const validEmail = email && z.email().safeParse(email).success ? email : null;

  // The buyer as a client, as the previous system's buyers became ones; not consumidor final.
  let clientId: string | null = null;
  let clientCreated = false;
  if (factura.buyer.idType !== CONSUMER_FINAL_ID_TYPE) {
    const [client] = await db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
      tx
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(
          and(
            eq(schema.clients.tenantId, ctx.tenantId),
            eq(schema.clients.idType, factura.buyer.idType),
            eq(schema.clients.identification, factura.buyer.identification),
          ),
        ),
    );
    if (client) clientId = client.id;
    else {
      const created = await createClient(ctx, db, {
        idType: factura.buyer.idType,
        identification: factura.buyer.identification,
        name: factura.buyer.name,
        emails: validEmail ? [validEmail] : [],
        address: factura.buyer.address,
      });
      clientId = created.id;
      clientCreated = true;
    }
  }

  const document = await importDocument(ctx, db, {
    issuePointId: point!.id,
    clientId,
    buyerEmail: validEmail,
    status: 'AUTHORIZED',
    // SRI hands back the signed document it authorized; it is both.
    signedXml: authorized.authorizationXml,
    authorizationXml: authorized.authorizationXml,
    authorizationNumber: authorized.authorizationNumber,
    authorizedAt: authorized.authorizedAt,
    createdAt: authorized.authorizedAt,
    events: [],
    exchanges: [
      {
        operation: 'authorization',
        outcome: 'AUTHORIZED',
        messages: authorized.messages.map(({ identifier, message, additionalInfo }) => ({
          identifier,
          message,
          additionalInfo,
        })),
        raw: authorized.raw,
        occurredAt: ctx.clock.now(),
      },
    ],
  });

  const collected = input.markCollected && hasFeature(ctx, 'RECEIVABLES');
  if (collected)
    await recordPayment(ctx, db, {
      documentId: document.id,
      amount: factura.total,
      paidOn: factura.issueDate,
      method: (factura.payments[0]?.method ?? '20') as '20',
      reference: 'Facturador del SRI',
    });

  // Forward only: the next factura here must not repeat its number.
  const counter = (await companySequentials(ctx, db)).find(
    (row) =>
      row.branchCode === branchCode && row.pointCode === pointCode && row.documentType === '01',
  );
  let nextInvoice: number | null = null;
  if (counter && counter.next <= factura.sequential) {
    nextInvoice = factura.sequential + 1;
    await setCompanySequentials(ctx, db, [
      { branchCode, pointCode, documentType: '01', next: nextInvoice },
    ]);
  }

  return {
    documentId: document.id,
    accessKey: key,
    number: `${branchCode}-${pointCode}-${String(factura.sequential).padStart(9, '0')}`,
    issueDate: factura.issueDate,
    buyer: factura.buyer.name,
    total: factura.total,
    clientCreated,
    collected,
    nextInvoice,
  };
}
