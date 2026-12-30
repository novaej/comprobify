import type { Logger } from '@comprobify/config/logger';
import { eq, schema, type Database } from '@comprobify/db';
import { completeBatches, processItem, startOrderBatch } from '../bulk';
import { startPaidPlan, submitProof } from '../billing';
import { createProduct } from '../catalog';
import type { KeyCipher } from '../certificates';
import {
  checkAuthorization,
  createCreditNote,
  createGuide,
  createInvoice,
  guideFromInvoice,
  invoiceSaleOrder,
  saveTemplate,
  sendDocument,
  voidDocument,
  type IssueDeps,
  type IssuedDocument,
} from '../documents';
import { createRateLimiter, createVerifiedUser, type Auth } from '../identity';
import { adjustStock, setOpeningBalance } from '../inventory';
import type { Jobs } from '../jobs';
import {
  addDays,
  ecuadorDate,
  fixedClock,
  startOfEcuadorDay,
  systemClock,
  type ActorContext,
  type PlatformActor,
} from '../kernel';
import { deliverNotificationEvent, type NotificationEvent } from '../notifications';
import { createClient, createProvider } from '../parties';
import { applyLaunchCatalog, changePlan, setBilling } from '../platform';
import {
  cancelPurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrder,
  markPurchaseOrderSent,
  receivePurchaseOrder,
} from '../purchasing';
import { recordPayment } from '../receivables';
import {
  cancelSaleOrder,
  confirmSaleOrder,
  createSaleOrder,
  getSaleOrder,
  type SaleOrder,
} from '../sales';
import { createMockSri, createSriClient, type MockOutcome } from '../sri';
import {
  acceptInvitation,
  companySettings,
  createBranch,
  goLive,
  inviteMember,
  onboardOrganization,
  resolveActor,
  setIssuePointDocumentType,
  type CreatedOrganization,
  type Role,
} from '../tenancy';
import { createTestP12, testRuc } from './certificates';

// ADR-086: made-up companies to work with locally, written through core's own functions so the
// data obeys today's rules, and a change that breaks one breaks the seed's test. SRI's answers come
// from a mock of its own, and what core queues is kept here: nothing is emailed or sent.

export type DemoDeps = {
  db: Database;
  auth: Auth;
  // Owns two of the companies, so one sign-in sees them and the platform area.
  operator: PlatformActor;
  keyCipher: KeyCipher;
  logger: Logger;
  issue: Omit<IssueDeps, 'jobs' | 'keyCipher'>;
  // For every made-up account.
  password: string;
  // The operator's real company, from their own .env and never from this file. With its .p12 it can
  // issue against SRI's test service, which refuses the made-up ones; without, it gets a test one.
  own?: {
    ruc: string;
    legalName: string;
    certificate?: { file: Uint8Array; password: string };
  };
  log?: (line: string) => void;
};

export type DemoSummary = {
  companies: { name: string; about: string }[];
  accounts: { email: string; about: string }[];
};

const DAYS = 75;
const CAFE = 'Café Andino Demo S.A.';
const FERRETERIA = 'Ferretería Demo El Tornillo';
const CONSULTORA = 'Consultora Demo Cía. Ltda.';
const email = (name: string) => `${name}@demo.example.com`;

// A cédula with a valid check digit from its first nine, so the forms accept it.
function cedula(first: string): string {
  const sum = [...first].reduce((total, digit, index) => {
    const value = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return `${first}${(10 - (sum % 10)) % 10}`;
}

const PRODUCTS = [
  { code: 'CAF-250', name: 'Café molido 250 g', cents: 650, cost: '3.10', iva: '4', stock: 240 },
  { code: 'CAF-1K', name: 'Café en grano 1 kg', cents: 1450, cost: '8.20', iva: '4', stock: 150 },
  {
    code: 'FIL-100',
    name: 'Filtros de papel x100',
    cents: 275,
    cost: '1.05',
    iva: '4',
    stock: 400,
  },
  {
    code: 'PRE-600',
    name: 'Prensa francesa 600 ml',
    cents: 2800,
    cost: '15.40',
    iva: '4',
    stock: 45,
  },
  { code: 'MOL-01', name: 'Molinillo manual', cents: 4500, cost: '26.00', iva: '4', stock: 6 },
  { code: 'PAN-01', name: 'Pan de casa', cents: 120, cost: '0.45', iva: '0', stock: 300 },
  {
    code: 'CAP-01',
    name: 'Capacitación de barista',
    cents: 3500,
    cost: null,
    iva: '4',
    stock: null,
  },
] as const;

const money = (cents: number) => (cents / 100).toFixed(2);

export async function seedDemoData(deps: DemoDeps): Promise<DemoSummary> {
  const { db, keyCipher, logger, operator, password } = deps;
  const log = deps.log ?? (() => undefined);
  const [already] = await db.withSystem('demo data: look for an earlier run', ({ db: tx }) =>
    tx
      .select({ id: schema.tenants.id })
      .from(schema.tenants)
      .where(eq(schema.tenants.legalName, CAFE))
      .limit(1),
  );
  if (already) throw new Error('This database already has the demo data. Reset it first.');

  // What core asks to queue. Only the notices are delivered, below, for the bell; the rest is left.
  const notices: NotificationEvent[] = [];
  const emailed: { to: string; url: string }[] = [];
  const enqueue: Jobs['enqueue'] = (_tx, queue, payload) => {
    if (queue === 'notifications.send') notices.push(payload as NotificationEvent);
    if (queue === 'email.send') {
      const { to, params } = payload as { to: string; params?: { url?: string } };
      if (params?.url) emailed.push({ to, url: params.url });
    }
    return Promise.resolve(null);
  };
  const jobs = { enqueue };
  const notice = { jobs, appUrl: 'http://localhost:3000' };
  const issue: IssueDeps = { ...deps.issue, keyCipher, jobs };
  const mock = createMockSri();
  const sri = createSriClient({ transport: mock.transport, logger });

  const today = ecuadorDate(systemClock.now());
  // Mid-morning in Ecuador, so many days ago; today's are a few minutes old.
  const at = (daysAgo: number) =>
    fixedClock(
      daysAgo === 0
        ? new Date(systemClock.now().getTime() - 60_000).toISOString()
        : new Date(
            startOfEcuadorDay(addDays(today, -daysAgo)).getTime() + 10 * 3_600_000,
          ).toISOString(),
    );
  const on = (ctx: ActorContext, daysAgo: number): ActorContext => ({ ...ctx, clock: at(daysAgo) });

  type Answer = 'AUTHORIZED' | 'RECEIVED' | 'RETURNED' | 'NOT_AUTHORIZED' | 'SEND_FAILED';
  const answer = async (ctx: ActorContext, document: IssuedDocument, outcome: Answer) => {
    const replies: Partial<Record<Answer, ['reception' | 'authorization', MockOutcome]>> = {
      RECEIVED: ['authorization', { kind: 'pending' }],
      RETURNED: [
        'reception',
        { kind: 'returned', code: '35', message: 'ARCHIVO NO CUMPLE ESTRUCTURA XML' },
      ],
      NOT_AUTHORIZED: [
        'authorization',
        { kind: 'notAuthorized', code: '56', message: 'ESTABLECIMIENTO CERRADO' },
      ],
      SEND_FAILED: ['reception', { kind: 'transport' }],
    };
    const reply = replies[outcome];
    if (reply) mock.queue(...reply);
    const sending = { db, sri, jobs, clock: ctx.clock, logger, random: () => 0.5 };
    const ref = { tenantId: ctx.tenantId, documentId: document.id };
    await sendDocument(sending, ref);
    await checkAuthorization(sending, ref);
  };

  const account = (name: string, slug: string) =>
    createVerifiedUser(deps.auth, { name, email: email(slug), password, locale: 'es' });
  const company = (
    ownerUserId: string,
    legalName: string,
    mainAddress: string,
    given: {
      certificateDays?: number;
      ruc?: string;
      certificate?: NonNullable<DemoDeps['own']>['certificate'];
    } = {},
  ) => {
    const ruc = given.ruc ?? testRuc();
    return onboardOrganization(
      db,
      {
        ownerUserId,
        ruc,
        legalName,
        tradeName: null,
        mainAddress,
        requiredAccounting: true,
        branch: { code: '001', name: 'Matriz', address: mainAddress },
        issuePointCode: '001',
        certificate: given.certificate ?? {
          file: createTestP12({
            ruc,
            notBefore: new Date('2020-01-01'),
            notAfter: new Date(
              systemClock.now().getTime() + (given.certificateDays ?? 700) * 86_400_000,
            ),
          }),
          password: 'secret',
        },
        logo: null,
      },
      { keyCipher, clock: systemClock },
    );
  };
  const actorOf = (userId: string, tenantId: string) =>
    resolveActor(db, { userId, tenantId, clock: systemClock });
  const plan = async (org: CreatedOrganization, planKey: string) => {
    await setBilling(operator, db, {
      realTenantId: org.realTenantId,
      complimentary: true,
      reason: 'Datos de prueba',
    });
    await changePlan(operator, db, { realTenantId: org.realTenantId, planKey });
  };
  const warehouses = async (ctx: ActorContext) => {
    const rows = await db.withTenant({ tenantId: ctx.tenantId }, ({ db: tx }) =>
      tx
        .select({ id: schema.warehouses.id, branch: schema.branches.code })
        .from(schema.warehouses)
        .innerJoin(schema.branches, eq(schema.branches.id, schema.warehouses.branchId)),
    );
    return (code: string) => rows.find((row) => row.branch === code)!.id;
  };

  await applyLaunchCatalog(operator, db, notice);
  log('Plans and prices: the launch catalog');

  // ---- The operator's own, first so a wrong .p12 stops at once: live and ready to issue, with a
  // small catalog on both sides and no documents, so what it sends to SRI is only what you issue. ----
  const { own } = deps;
  if (own) {
    const mine = await company(operator.userId, own.legalName, 'Quito', own);
    await plan(mine, 'ENTERPRISE');
    const side = await actorOf(operator.userId, mine.twinTenantId);
    for (const item of [PRODUCTS[0], PRODUCTS[5], PRODUCTS[6]])
      await createProduct(side, db, {
        code: item.code,
        name: item.name,
        kind: item.stock === null ? 'SERVICE' : 'GOOD',
        price: money(item.cents),
        cost: item.cost,
        ivaRateCode: item.iva,
        tracksStock: false,
      });
    await createClient(side, db, {
      idType: '05',
      identification: cedula('171003406'),
      name: 'María López',
      emails: [email('cliente1')],
      phone: '0990000000',
      address: 'Quito',
    });
    await goLive(side, db, { requireAgreements: false, copyMasterData: true });
    log(`${own.legalName}: live, with ${own.certificate ? 'its own' : 'a test'} signature`);
  }

  // ---- The full company: live, on Empresa, with a team and two and a half months of work. ----
  const cafe = await company(operator.userId, CAFE, 'Av. Amazonas N34-12, Quito');
  await plan(cafe, 'ENTERPRISE');
  const twin = await actorOf(operator.userId, cafe.twinTenantId);
  await createBranch(twin, db, {
    code: '002',
    name: 'Sucursal Cumbayá',
    address: 'Av. Interoceánica km 12, Quito',
  });
  await goLive(on(twin, DAYS + 1), db, { requireAgreements: false });
  const owner = await actorOf(operator.userId, cafe.realTenantId);

  const accounts: DemoSummary['accounts'] = [];
  const rateLimiter = createRateLimiter(db.identity, () => systemClock.now());
  const inviteDeps = { jobs: jobs as Jobs, appUrl: notice.appUrl, rateLimiter };
  const team: [Exclude<Role, 'OWNER'>, string, string, string][] = [
    ['ADMIN', 'Andrea Administradora', 'admin', 'Administradora'],
    ['SALES', 'Víctor Ventas', 'ventas', 'Ventas'],
    ['PURCHASING', 'Carla Compras', 'compras', 'Compras'],
    ['ACCOUNTANT', 'Camila Contadora', 'contadora', 'Contadora'],
    ['VIEWER', 'Leo Lector', 'lector', 'Solo lectura'],
  ];
  for (const [role, name, slug, about] of team) {
    const { id } = await account(name, slug);
    await inviteMember(owner, db, { email: email(slug), role, locale: 'es' }, inviteDeps);
    const { url } = emailed.findLast((sent) => sent.to === email(slug))!;
    await acceptInvitation(
      db,
      { token: new URL(url).searchParams.get('token')!, userId: id, userEmail: email(slug) },
      systemClock,
    );
    accounts.push({ email: email(slug), about: `${about} en ${CAFE}` });
  }
  await inviteMember(
    owner,
    db,
    { email: email('pendiente'), role: 'SALES', locale: 'es' },
    inviteDeps,
  );
  log(`${CAFE}: team`);

  const settings = await companySettings(owner, db);
  const pointId = settings.branches.find((branch) => branch.code === '001')!.issuePoints[0]!.id;
  for (const documentType of ['04', '06'] as const)
    await setIssuePointDocumentType(owner, db, {
      issuePointId: pointId,
      documentType,
      enabled: true,
    });
  const warehouseOf = await warehouses(owner);
  const matriz = warehouseOf('001');

  const start = on(owner, DAYS);
  const products = new Map<string, string>();
  for (const item of PRODUCTS) {
    const { id } = await createProduct(start, db, {
      code: item.code,
      name: item.name,
      kind: item.stock === null ? 'SERVICE' : 'GOOD',
      price: money(item.cents),
      cost: item.cost,
      ivaRateCode: item.iva,
      tracksStock: item.stock !== null,
    });
    products.set(item.code, id);
    if (item.stock !== null)
      await setOpeningBalance(start, db, {
        productId: id,
        warehouseId: matriz,
        quantity: String(item.stock),
        unitCost: item.cost,
      });
  }
  await setOpeningBalance(start, db, {
    productId: products.get('CAF-250')!,
    warehouseId: warehouseOf('002'),
    quantity: '40',
    unitCost: '3.10',
  });

  const people = [
    ['05', cedula('171003406'), 'María López'],
    ['05', cedula('092345678'), 'José Andrade'],
    ['05', cedula('010456789'), 'Lucía Cordero'],
    ['04', testRuc(), 'Restaurante Demo La Ronda'],
    ['04', testRuc(), 'Hotel Demo Mitad del Mundo'],
    ['04', testRuc(), 'Oficinas Demo del Norte'],
    ['06', 'DEMO123456', 'Emily Carter'],
  ] as const;
  const clients: string[] = [];
  for (const [index, [idType, identification, name]] of people.entries())
    clients.push(
      (
        await createClient(start, db, {
          idType,
          identification,
          name,
          emails: [email(`cliente${index + 1}`)],
          phone: `099000000${index}`,
          address: 'Quito',
          ...(idType === '04' ? { paymentTerm: 30, paymentTermUnit: 'dias' as const } : {}),
        })
      ).id,
    );
  const providers: string[] = [];
  for (const [index, name] of ['Tostadora Demo S.A.', 'Importadora Demo Cía. Ltda.'].entries())
    providers.push(
      (
        await createProvider(start, db, {
          idType: '04',
          identification: testRuc(),
          name,
          emails: [email(`proveedor${index + 1}`)],
          phone: '022000000',
          address: 'Guayaquil',
        })
      ).id,
    );
  log(
    `${CAFE}: ${PRODUCTS.length} products, ${people.length} clients, ${providers.length} providers`,
  );

  type Sale = { lines: [number, number][]; client: number | null; credit?: boolean };
  // `lines` are [product, quantity]. The payment is the exact total, IVA rounded once a rate.
  const invoice = async (daysAgo: number, sale: Sale) => {
    const ctx = on(owner, daysAgo);
    const items = sale.lines.map(([product, quantity]) => ({ ...PRODUCTS[product]!, quantity }));
    const base = (rate: string) =>
      items
        .filter((item) => item.iva === rate)
        .reduce((sum, item) => sum + item.cents * item.quantity, 0);
    const total = base('0') + base('4') + Math.round((base('4') * 15) / 100);
    const document = await createInvoice(
      ctx,
      db,
      {
        issuePointId: pointId,
        clientId: sale.client === null ? null : clients[sale.client]!,
        lines: items.map((item) => ({
          productId: products.get(item.code)!,
          code: item.code,
          name: item.name,
          quantity: String(item.quantity),
          unitPrice: money(item.cents),
          ivaRateCode: item.iva,
        })),
        payments: [
          sale.credit
            ? { method: '20', amount: money(total), term: 30, termUnit: 'dias' }
            : { method: '01', amount: money(total) },
        ],
      },
      issue,
    );
    return { ctx, document, total };
  };

  let authorized: Awaited<ReturnType<typeof invoice>> | undefined;
  let issued = 0;
  for (let daysAgo = DAYS - 1; daysAgo > 7; daysAgo -= 2) {
    const n = issued++;
    const credit = n % 3 === 0;
    const sale = await invoice(daysAgo, {
      // Firms buy on credit, people and consumidor final pay at once.
      client: credit ? 3 + (n % 9) / 3 : n % 5 === 1 ? null : n % 3,
      credit,
      lines: credit
        ? [
            [0, 6 + (n % 4)],
            [2, 5],
            [6, 1],
          ]
        : [
            [n % 3, 1 + (n % 3)],
            [5, 2],
          ],
    });
    await answer(sale.ctx, sale.document, 'AUTHORIZED');
    // Cash is collected at once. Of the credit sales, one in three is paid, one half paid, and one
    // owes everything.
    const paid = !credit || n % 9 === 0 ? sale.total : n % 9 === 3 ? Math.floor(sale.total / 2) : 0;
    if (paid > 0)
      await recordPayment(on(owner, credit ? daysAgo - 5 : daysAgo), db, {
        documentId: sale.document.id,
        amount: money(paid),
        method: credit ? '20' : '01',
        reference: credit ? `TRF-${1000 + n}` : null,
      });
    authorized = sale;
  }

  // One of each answer, in the last days, and one still waiting to be sent.
  const small: Sale = { client: 1, lines: [[1, 1]] };
  for (const [daysAgo, outcome] of [
    [4, 'NOT_AUTHORIZED'],
    [2, 'RECEIVED'],
    [0, 'RETURNED'],
    [0, 'SEND_FAILED'],
  ] as const) {
    const sale = await invoice(daysAgo, small);
    await answer(sale.ctx, sale.document, outcome);
  }
  await invoice(0, small);

  for (const lines of [[[0, 2]], [[3, 1]]] as [number, number][][]) {
    const sale = await invoice(0, { client: null, lines });
    await answer(sale.ctx, sale.document, 'AUTHORIZED');
    await recordPayment(sale.ctx, db, {
      documentId: sale.document.id,
      amount: money(sale.total),
      method: '01',
    });
  }

  const voided = await invoice(0, small);
  await answer(voided.ctx, voided.document, 'AUTHORIZED');
  const { accessKey } = voided.document;
  mock.void(accessKey);
  await voidDocument(voided.ctx, db, voided.document.id, {}, { sri, jobs });

  const source = authorized!;
  const credited = on(owner, 3);
  await answer(
    credited,
    await createCreditNote(
      credited,
      db,
      {
        issuePointId: pointId,
        originId: source.document.id,
        reason: 'Devolución de mercadería',
        lines: [{ sourcePosition: 1, quantity: '1', kind: 'RETURN' }],
      },
      issue,
    ),
    'AUTHORIZED',
  );
  const moved = await invoice(1, { client: 3, lines: [[0, 5]] });
  await answer(moved.ctx, moved.document, 'AUTHORIZED');
  const { recipient, originId } = await guideFromInvoice(moved.ctx, db, moved.document.id);
  await answer(
    moved.ctx,
    await createGuide(
      moved.ctx,
      db,
      {
        issuePointId: pointId,
        originId,
        departureAddress: 'Av. Amazonas N34-12, Quito',
        carrier: { idType: '05', identification: cedula('171003406'), name: 'Transportes Demo' },
        transportStart: ecuadorDate(moved.ctx.clock.now()),
        transportEnd: addDays(ecuadorDate(moved.ctx.clock.now()), 1),
        plate: 'PBA1234',
        recipients: [{ ...recipient, address: recipient.address || 'Quito' }],
      },
      issue,
    ),
    'AUTHORIZED',
  );
  await saveTemplate(owner, db, {
    name: 'Pedido semanal del restaurante',
    content: {
      clientId: clients[3]!,
      lines: [
        {
          productId: products.get('CAF-1K')!,
          code: 'CAF-1K',
          name: 'Café en grano 1 kg',
          quantity: '4',
          unitPrice: '14.50',
          ivaRateCode: '4',
        },
      ],
      payments: [{ method: '20', amount: '66.70', term: 30, termUnit: 'dias' }],
    },
  });
  log(`${CAFE}: invoices over ${DAYS} days, a credit note, a guía, and one of each SRI answer`);

  const buy = (daysAgo: number, code: string, quantity: string, unitCost: string) =>
    createPurchaseOrder(on(owner, daysAgo), db, {
      providerId: providers[code.startsWith('CAF') ? 0 : 1]!,
      warehouseId: matriz,
      expectedDate: addDays(ecuadorDate(at(daysAgo).now()), 10),
      lines: [{ productId: products.get(code)!, quantity, unitCost }],
    });
  const receive = async (daysAgo: number, orderId: string, quantity: string) => {
    const { lines } = await getPurchaseOrder(owner, db, orderId);
    await receivePurchaseOrder(on(owner, daysAgo), db, {
      orderId,
      lines: [{ lineId: lines[0]!.id, quantity }],
    });
  };
  const received = await buy(40, 'CAF-250', '100', '3.30');
  await markPurchaseOrderSent(on(owner, 40), db, received.id);
  await receive(33, received.id, '100');
  const partial = await buy(12, 'PRE-600', '20', '15.90');
  await markPurchaseOrderSent(on(owner, 12), db, partial.id);
  await receive(5, partial.id, '8');
  const sent = await buy(6, 'MOL-01', '10', '26.50');
  await markPurchaseOrderSent(on(owner, 6), db, sent.id);
  const dropped = await buy(9, 'FIL-100', '50', '1.10');
  await cancelPurchaseOrder(on(owner, 8), db, { id: dropped.id, reason: 'Precio desactualizado' });
  await buy(1, 'CAF-1K', '30', '8.40');
  await adjustStock(on(owner, 15), db, {
    productId: products.get('PAN-01')!,
    warehouseId: matriz,
    direction: 'OUT',
    quantity: '12',
    reason: 'Producto dañado',
  });

  const order = async (daysAgo: number, client: number, code: string, quantity: string) =>
    createSaleOrder(on(owner, daysAgo), db, {
      clientId: clients[client]!,
      warehouseId: matriz,
      lines: [
        {
          productId: products.get(code)!,
          quantity,
          unitPrice: money(PRODUCTS.find((item) => item.code === code)!.cents),
        },
      ],
    });
  const billOrder = async (daysAgo: number, { id }: SaleOrder, quantity: string) => {
    const ctx = on(owner, daysAgo);
    const { lines } = await getSaleOrder(owner, db, id);
    const document = await invoiceSaleOrder(
      ctx,
      db,
      {
        orderId: id,
        issuePointId: pointId,
        lines: [{ orderLineId: lines[0]!.id, quantity }],
        payments: [{ method: '20', term: 30, termUnit: 'dias' }],
      },
      issue,
    );
    await answer(ctx, document, 'AUTHORIZED');
  };
  const whole = await order(10, 4, 'CAF-1K', '6');
  await confirmSaleOrder(on(owner, 10), db, whole.id);
  await billOrder(9, whole, '6');
  const part = await order(6, 3, 'CAF-250', '20');
  await confirmSaleOrder(on(owner, 6), db, part.id);
  await billOrder(5, part, '8');
  const ready = await order(2, 5, 'FIL-100', '15');
  await confirmSaleOrder(on(owner, 2), db, ready.id);
  await order(1, 0, 'PRE-600', '1');
  const lost = await order(4, 2, 'MOL-01', '1');
  await cancelSaleOrder(on(owner, 3), db, { id: lost.id, reason: 'El cliente desistió' });

  // A batch of five, one of which was cancelled meanwhile and fails.
  const batch = on(owner, 1);
  const batched: string[] = [];
  for (let client = 0; client < 5; client++) {
    const created = await order(1, client, 'CAF-250', '2');
    await confirmSaleOrder(batch, db, created.id);
    batched.push(created.id);
  }
  const { id: batchId } = await startOrderBatch(
    batch,
    db,
    { issuePointId: pointId, orderIds: batched, payment: { method: '01' } },
    { jobs },
  );
  await cancelSaleOrder(batch, db, { id: batched[4]!, reason: 'Pedido repetido' });
  const items = await db.withTenant({ tenantId: owner.tenantId }, ({ db: tx }) =>
    tx
      .select({ id: schema.bulkBatchItems.id })
      .from(schema.bulkBatchItems)
      .where(eq(schema.bulkBatchItems.batchId, batchId)),
  );
  const bulk = { db, jobs, clock: batch.clock, logger, issue: { ...deps.issue, keyCipher } };
  for (const item of items) await processItem(bulk, { tenantId: owner.tenantId, itemId: item.id });
  const made = await db.withTenant({ tenantId: owner.tenantId }, ({ db: tx }) =>
    tx
      .select({ id: schema.documents.id, accessKey: schema.documents.accessKey })
      .from(schema.bulkBatchItems)
      .innerJoin(schema.documents, eq(schema.documents.id, schema.bulkBatchItems.documentId))
      .where(eq(schema.bulkBatchItems.batchId, batchId)),
  );
  for (const document of made) await answer(batch, document as IssuedDocument, 'AUTHORIZED');
  await completeBatches(bulk);
  log(`${CAFE}: purchase and sale orders in every state, and a batch with one failure`);

  // ---- Still practising: only its test copy works, on Gratis. ----
  const ferreteria = await company(operator.userId, FERRETERIA, 'Calle Bolívar 5-20, Cuenca');
  const practice = await actorOf(operator.userId, ferreteria.twinTenantId);
  const martillo = await createProduct(practice, db, {
    code: 'MAR-01',
    name: 'Martillo de carpintero',
    kind: 'GOOD',
    price: '12',
    cost: '7',
    ivaRateCode: '4',
    tracksStock: false,
  });
  const cliente = await createClient(practice, db, {
    idType: '05',
    identification: cedula('010456789'),
    name: 'Pedro Constructor',
    emails: [email('pedro')],
  });
  const tryOut = await createInvoice(
    on(practice, 0),
    db,
    {
      issuePointId: (await companySettings(practice, db)).branches[0]!.issuePoints[0]!.id,
      clientId: cliente.id,
      lines: [
        {
          productId: martillo.id,
          code: 'MAR-01',
          name: 'Martillo de carpintero',
          quantity: '2',
          unitPrice: '12',
          ivaRateCode: '4',
        },
      ],
      payments: [{ method: '01', amount: '27.60' }],
    },
    issue,
  );
  await answer(on(practice, 0), tryOut, 'AUTHORIZED');
  log(`${FERRETERIA}: in Pruebas, on Gratis`);

  // ---- Someone else's: a transfer for the operator to review, and a signature about to expire. ----
  const { id: consultant } = await account('Daniela Dueña', 'duena');
  accounts.push({ email: email('duena'), about: `Propietaria de ${CONSULTORA}` });
  const consultora = await company(consultant, CONSULTORA, 'Av. 9 de Octubre 100, Guayaquil', {
    certificateDays: 10,
  });
  await goLive(await actorOf(consultant, consultora.twinTenantId), db, {
    requireAgreements: false,
  });
  const client = await actorOf(consultant, consultora.realTenantId);
  const payment = await startPaidPlan(client, db, { planKey: 'BUSINESS', interval: 'MONTHLY' });
  await submitProof(
    client,
    db,
    {
      paymentId: payment.id,
      reference: 'DEMO-0001',
      files: [{ filename: 'comprobante.png', content: PIXEL }],
    },
    { jobs },
  );
  log(`${CONSULTORA}: live, its first payment waiting for review`);

  const quiet = { db, notice: { ...notice, jobs: { enqueue: () => Promise.resolve(null) } } };
  for (const event of notices) await deliverNotificationEvent(quiet, event);

  return {
    companies: [
      ...(own
        ? [
            {
              name: own.legalName,
              about: `la tuya, en producción, plan Empresa, sin comprobantes, con ${own.certificate ? 'tu firma' : 'una firma de prueba'}`,
            },
          ]
        : []),
      { name: CAFE, about: 'en producción, plan Empresa, con datos de todo' },
      { name: FERRETERIA, about: 'todavía en Pruebas, plan Gratis' },
      { name: CONSULTORA, about: 'pago por revisar y firma por vencer; no es tuya' },
    ],
    accounts,
  };
}

// The smallest PNG, as proof of the transfer.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
