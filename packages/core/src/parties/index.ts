import {
  and,
  CLIENT_ID_TYPES,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  schema,
  sql,
  type Database,
  type Tx,
} from '@comprobify/db';
import { z } from 'zod';
import {
  cursorInput,
  DomainError,
  keysetPage,
  LIST_STATUSES,
  listOrder,
  requireFeature,
  requirePermission,
  stateCondition,
  type ActorContext,
  type KeysetPage,
  type ListDirection,
  type StateOptions,
} from '../kernel';
import { auditActor, auditFieldsChanged, recordAudit } from '../audit';
import { refuseAnonymized } from './anonymize';
import { clientInput, line } from './input';

export { isValidCedula, isValidIdentification } from './identification';
export { CLIENT_ID_TYPES };
export { clientInput } from './input';
export { CLIENT_IMPORT_MAX_ROWS, exportClients, importClients } from './clients-import';
export type { ClientImportResult } from './clients-import';
export {
  createProvider,
  getProvider,
  listProviders,
  PROVIDER_SORTS,
  providerForOrder,
  providerInput,
  setProviderActive,
  updateProvider,
} from './providers';
export type { Provider } from './providers';
export {
  ANONYMIZED_NAME,
  anonymizeParties,
  PARTY_KINDS,
  partiesByIdentification,
} from './anonymize';
export type { PartyEntry, PartyKind } from './anonymize';

// FR-MD-2: the company's clients. Consumidor final is built in, never a row; a company
// and its twin keep their own lists.

export type Client = typeof schema.clients.$inferSelect;

const isUniqueViolation = (error: unknown) => {
  const pgError = error instanceof Error && error.cause ? error.cause : error;
  return (
    typeof pgError === 'object' && pgError !== null && 'code' in pgError && pgError.code === '23505'
  );
};

function canRead(ctx: ActorContext) {
  requireFeature(ctx, 'CLIENTS');
  requirePermission(ctx, 'clients.read');
}
function canManage(ctx: ActorContext) {
  requireFeature(ctx, 'CLIENTS');
  requirePermission(ctx, 'clients.manage');
}

// Active first by name; a search matches the name or the identification.
export const CLIENT_SORTS = ['name', 'identification'] as const;

export async function listClients(
  ctx: ActorContext,
  db: Database,
  options: StateOptions & {
    query?: string;
    // By identification type (SRI's codes).
    idType?: string;
    sort?: (typeof CLIENT_SORTS)[number];
    direction?: ListDirection;
  } = {},
): Promise<Client[]> {
  canRead(ctx);
  const { clients } = schema;
  const query = options.query?.trim().slice(0, 100);
  const pattern = query ? `%${query.replaceAll(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  return db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
    tx
      .select()
      .from(clients)
      .where(
        and(
          stateCondition(clients.active, options),
          options.idType ? eq(clients.idType, options.idType) : undefined,
          pattern
            ? or(ilike(clients.name, pattern), ilike(clients.identification, pattern))
            : undefined,
        ),
      )
      .orderBy(
        ...listOrder(
          clients.active,
          clients.name,
          { name: clients.name, identification: clients.identification },
          options.sort,
          options.direction,
        ),
      )
      .limit(200),
  );
}

// The API's list (ADR-067): oldest first by id, so a client syncing its copy pages through every
// row once, whatever is added meanwhile. Keyset, never OFFSET (ADR-047).
export const clientPageInput = z.object({
  query: z.string().trim().max(100).optional(),
  identification: z.string().trim().max(20).optional(),
  status: z.enum(LIST_STATUSES).default('all'),
  after: cursorInput,
  limit: z.number().int().min(1).max(100).default(25),
});
export type ClientPageInput = z.input<typeof clientPageInput>;

export async function pageClients(
  ctx: ActorContext,
  db: Database,
  raw: ClientPageInput = {},
): Promise<KeysetPage<Client>> {
  canRead(ctx);
  const input = clientPageInput.parse(raw);
  const { clients } = schema;
  const pattern = input.query ? `%${input.query.replaceAll(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const where = and(
    stateCondition(clients.active, { status: input.status }),
    input.identification ? eq(clients.identification, input.identification) : undefined,
    pattern ? or(ilike(clients.name, pattern), ilike(clients.identification, pattern)) : undefined,
  );
  return db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
    keysetPage(
      [{ expr: sql`${clients.id}`, direction: 'asc' }],
      { after: input.after },
      input.limit,
      (seek, order, limit) =>
        tx
          .select()
          .from(clients)
          .where(and(where, seek))
          .orderBy(...order)
          .limit(limit),
      (row) => [row.id],
    ),
  );
}

// What an invoice may change on its client, from the form (FR-MD-2): never the
// identification, which would make it another client.
export const buyerChangesInput = z.object({
  name: line(300),
  emails: z.array(z.email().max(254).toLowerCase()).max(5),
  phone: line(30).nullable(),
  address: line(300).nullable(),
});
export type BuyerChanges = z.input<typeof buyerChangesInput>;

// Inside the invoice's transaction, so the client and the document change together.
export async function updateBuyerDetails(
  ctx: ActorContext,
  tx: Tx,
  id: string,
  raw: BuyerChanges,
): Promise<void> {
  canManage(ctx);
  const changes = buyerChangesInput.parse(raw);
  const [row] = await tx.db
    .update(schema.clients)
    .set({ ...changes, updatedAt: sql`now()` })
    .where(
      and(
        eq(schema.clients.id, id),
        eq(schema.clients.tenantId, ctx.tenantId),
        isNull(schema.clients.anonymizedAt),
      ),
    )
    .returning({ id: schema.clients.id });
  if (!row) throw new DomainError('NOT_FOUND', 'Client not found');
}

// The buyer of a new document, read inside its transaction. Issuing needs only
// documents.issue: the plan losing CLIENTS keeps existing clients usable (FR-PLAN-3).
export async function buyerForDocument(
  ctx: ActorContext,
  tx: Tx,
  id: string,
): Promise<Pick<Client, 'idType' | 'identification' | 'name' | 'address' | 'emails'>> {
  const [row] = await tx.db
    .select()
    .from(schema.clients)
    .where(and(eq(schema.clients.id, id), eq(schema.clients.tenantId, ctx.tenantId)));
  if (!row) throw new DomainError('NOT_FOUND', 'Client not found');
  if (!row.active) throw new DomainError('CLIENT_INACTIVE', 'This client is inactive');
  return row;
}

export async function getClient(ctx: ActorContext, db: Database, id: string): Promise<Client> {
  canRead(ctx);
  const clientId = z.uuid().parse(id);
  const [row] = await db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
    tx.select().from(schema.clients).where(eq(schema.clients.id, clientId)),
  );
  if (!row) throw new DomainError('NOT_FOUND', 'Client not found');
  return row;
}

const CLIENT_AUDITED_FIELDS = [
  'idType',
  'identification',
  'name',
  'emails',
  'phone',
  'address',
  'paymentTerm',
  'paymentTermUnit',
] as const;

export async function createClient(
  ctx: ActorContext,
  db: Database,
  raw: z.input<typeof clientInput>,
): Promise<Client> {
  canManage(ctx);
  const input = clientInput.parse(raw);
  try {
    const [row] = await db.withTenant({ tenantId: ctx.tenantId }, async ({ db: tx }) => {
      const created = await tx
        .insert(schema.clients)
        .values({ tenantId: ctx.tenantId, ...input })
        .returning();
      await recordAudit(tx, {
        tenantId: ctx.tenantId,
        ...auditActor(ctx),
        action: 'client.created',
        details: { label: `${input.identification} · ${input.name}` },
      });
      return created;
    });
    return row!;
  } catch (error) {
    if (isUniqueViolation(error))
      throw new DomainError('IDENTIFICATION_TAKEN', 'A client with that identification exists');
    throw error;
  }
}

export async function updateClient(
  ctx: ActorContext,
  db: Database,
  id: string,
  raw: z.input<typeof clientInput>,
): Promise<Client> {
  canManage(ctx);
  const clientId = z.uuid().parse(id);
  const input = clientInput.parse(raw);
  try {
    const row = await db.withTenant({ tenantId: ctx.tenantId }, async ({ db: tx }) => {
      const [before] = await tx
        .select()
        .from(schema.clients)
        .where(eq(schema.clients.id, clientId));
      refuseAnonymized(before);
      const [updated] = await tx
        .update(schema.clients)
        .set({ ...input, updatedAt: sql`now()` })
        .where(eq(schema.clients.id, clientId))
        .returning();
      if (!before || !updated) return null;
      // Whose data it is, so the log names which fields changed and not what they became.
      const fields = auditFieldsChanged(before, updated, CLIENT_AUDITED_FIELDS);
      if (fields.length > 0)
        await recordAudit(tx, {
          tenantId: ctx.tenantId,
          ...auditActor(ctx),
          action: 'client.updated',
          details: { label: `${updated.identification} · ${updated.name}`, fields },
        });
      return updated;
    });
    if (!row) throw new DomainError('NOT_FOUND', 'Client not found');
    return row;
  } catch (error) {
    if (isUniqueViolation(error))
      throw new DomainError('IDENTIFICATION_TAKEN', 'A client with that identification exists');
    throw error;
  }
}

// No hard deletes (rule 12): an inactive client stays on its documents, off the pickers.
export async function setClientActive(
  ctx: ActorContext,
  db: Database,
  input: { id: string; active: boolean },
): Promise<void> {
  canManage(ctx);
  const clientId = z.uuid().parse(input.id);
  const updated = await db.withTenant({ tenantId: ctx.tenantId }, async ({ db: tx }) => {
    const [current] = await tx
      .select({ anonymizedAt: schema.clients.anonymizedAt })
      .from(schema.clients)
      .where(eq(schema.clients.id, clientId));
    refuseAnonymized(current);
    const rows = await tx
      .update(schema.clients)
      .set({ active: input.active, updatedAt: sql`now()` })
      .where(eq(schema.clients.id, clientId))
      .returning({
        id: schema.clients.id,
        identification: schema.clients.identification,
        name: schema.clients.name,
      });
    if (rows[0])
      await recordAudit(tx, {
        tenantId: ctx.tenantId,
        ...auditActor(ctx),
        action: 'client.active_changed',
        details: { label: `${rows[0].identification} · ${rows[0].name}`, active: input.active },
      });
    return rows;
  });
  if (updated.length === 0) throw new DomainError('NOT_FOUND', 'Client not found');
}

// The clients a CSV invoice batch names by identification, read in the caller's transaction.
export async function clientsByIdentification(
  tx: Tx,
  identifications: string[],
): Promise<{ id: string; identification: string; active: boolean }[]> {
  if (identifications.length === 0) return [];
  return tx.db
    .select({
      id: schema.clients.id,
      identification: schema.clients.identification,
      active: schema.clients.active,
    })
    .from(schema.clients)
    .where(inArray(schema.clients.identification, identifications));
}
