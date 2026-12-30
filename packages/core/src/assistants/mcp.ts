import type { Logger } from '@comprobify/config/logger';
import type { Database } from '@comprobify/db';
import { requireMcpAuth } from '@better-auth/mcp';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  apiClient,
  apiClients,
  apiDocument,
  apiDocuments,
  apiProduct,
  apiProducts,
  apiInvoiceInput,
  clientsQuery,
  documentsQuery,
  productsQuery,
  type ApiRateLimiter,
} from '../api';
import { TENANT_CLAIM, type Auth, type AssistantScope } from '../identity';
import { adjustmentInput, listStock, stockFilters } from '../inventory';
import { hasFeature, isDomainError, type ActorContext, type Clock } from '../kernel';
import { agingFilters, agingReport, paymentInput } from '../receivables';
import { dashboard } from '../reports';
import { listOrganizations, resolveActor } from '../tenancy';
import {
  confirmAction,
  confirmInput,
  previewInvoice,
  previewPayment,
  previewStockAdjustment,
  previewVoid,
  voidPreviewInput,
  type ActionDeps,
} from './actions';
import { findAssistantGrant } from './grants';

// ADR-070, ADR-074: the MCP server. Stateless: each request is verified, its actor resolved,
// and a server built for it alone. The assistant acts as the user, with the user's permissions
// now, the grant's scopes and the plan's MCP_READ / MCP_WRITE.

export type McpDeps = {
  db: Database;
  auth: Auth;
  limiter: ApiRateLimiter;
  logger: Pick<Logger, 'info' | 'error'>;
  clock: Clock;
  // The MCP server's address, the tokens' audience.
  resource: string;
  // What the writes need to issue and void (ADR-074).
  actions: ActionDeps;
};

// What a tool is given about the call.
type Call = { ctx: ActorContext; clientId: string; scopes: AssistantScope[]; deps: McpDeps };

// Results stay small: an assistant runs tools in loops and pays for every token of them.
const MAX_ROWS = 50;

const text = (value: unknown) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(value) }],
});
const refusal = (code: string, message: string) => ({
  isError: true,
  content: [{ type: 'text' as const, text: JSON.stringify({ error: code, message }) }],
});

const READ = { readOnlyHint: true, openWorldHint: false } as const;

// The read tools: what the screens show, never XML, never another company's data.
function registerReadTools(server: McpServer, call: Call, run: Runner): void {
  const { ctx } = call;
  const { db } = call.deps;

  server.registerTool(
    'whoami',
    {
      title: 'Who and where',
      description:
        'The company this connection works on (name, RUC, test or production), the user it acts as, and what it may do. Call it first.',
      annotations: READ,
    },
    () =>
      run('whoami', async () => {
        const company = (await listOrganizations(db, ctx.userId!)).find(
          (entry) => entry.realTenantId === ctx.tenantId || entry.twinTenantId === ctx.tenantId,
        );
        return {
          company: { name: company?.name ?? null, ruc: company?.ruc ?? null },
          environment: ctx.tenantMode === 'TEST' ? 'test' : 'production',
          role: company?.role ?? null,
          permissions: ctx.permissions,
          canOperate: call.scopes.includes('mcp:write') && hasFeature(ctx, 'MCP_WRITE'),
        };
      }),
  );

  server.registerTool(
    'search_documents',
    {
      title: 'Search documents',
      description:
        'Electronic documents (facturas 01, notas de crédito 04, guías de remisión 06), newest first. Filter by type, SRI status, issue dates (YYYY-MM-DD) or text (number, buyer, identification). Pages with `after`.',
      inputSchema: documentsQuery,
      annotations: READ,
    },
    (input) => run('search_documents', () => apiDocuments(ctx, db, input)),
  );

  server.registerTool(
    'get_document',
    {
      title: 'Read a document',
      description:
        "One document by id or 49-digit access key: buyer, lines, taxes, totals, payments, SRI status and SRI's messages.",
      inputSchema: z.object({ id: z.string().trim().min(1).max(64) }),
      annotations: READ,
    },
    ({ id }) => run('get_document', () => apiDocument(ctx, db, id)),
  );

  server.registerTool(
    'search_clients',
    {
      title: 'Search clients',
      description:
        'Clients by exact identification (RUC, cédula, passport) or by text. Pages with `after`.',
      inputSchema: clientsQuery,
      annotations: READ,
    },
    (input) => run('search_clients', () => apiClients(ctx, db, input)),
  );

  server.registerTool(
    'get_client',
    {
      title: 'Read a client',
      inputSchema: z.object({ id: z.uuid() }),
      annotations: READ,
    },
    ({ id }) => run('get_client', () => apiClient(ctx, db, id)),
  );

  server.registerTool(
    'search_products',
    {
      title: 'Search products',
      description: 'Products and services by exact code, kind or text. Pages with `after`.',
      inputSchema: productsQuery,
      annotations: READ,
    },
    (input) => run('search_products', () => apiProducts(ctx, db, input)),
  );

  server.registerTool(
    'get_product',
    {
      title: 'Read a product',
      inputSchema: z.object({ id: z.uuid() }),
      annotations: READ,
    },
    ({ id }) => run('get_product', () => apiProduct(ctx, db, id)),
  );

  server.registerTool(
    'dashboard',
    {
      title: 'Dashboard figures',
      description:
        "The dashboard: today's and this month's sales, documents by SRI status, top products, low stock, the plan's document quota and the signing certificate's expiry.",
      annotations: READ,
    },
    () => run('dashboard', () => dashboard(ctx, db)),
  );

  server.registerTool(
    'receivables_aging',
    {
      title: 'Receivables aging',
      description: `Unpaid invoices by how overdue they are, with totals per bucket. Filter by bucket or the buyer's identification. At most ${MAX_ROWS} invoices are listed; the totals count all.`,
      inputSchema: agingFilters,
      annotations: READ,
    },
    (input) =>
      run('receivables_aging', async () => {
        const report = await agingReport(ctx, db, input);
        return {
          ...report,
          rows: report.rows.slice(0, MAX_ROWS),
          listed: Math.min(report.rows.length, MAX_ROWS),
          count: report.rows.length,
        };
      }),
  );

  server.registerTool(
    'stock',
    {
      title: 'Stock',
      description:
        'Goods that track stock, with what each warehouse (or all) holds, is reserved and is available. Filter by text or warehouse; 50 a page.',
      inputSchema: stockFilters,
      annotations: READ,
    },
    (input) => run('stock', () => listStock(ctx, db, input)),
  );
}

// Previews have no effect but a stored confirmation; only confirm_action changes anything.
const PREVIEW = { readOnlyHint: true, openWorldHint: false } as const;
const STEP = 'Nothing happens yet: it returns a preview and a confirmationId for confirm_action.';

function registerWriteTools(server: McpServer, call: Call, run: Runner): void {
  const { db } = call.deps;
  const asker = { ctx: call.ctx, clientId: call.clientId };

  server.registerTool(
    'preview_invoice',
    {
      title: 'Prepare an invoice',
      description: `A factura: the issue point (\`001-001\`, or its id; optional with one), the buyer as a clientId or its data (none is consumidor final), the lines and the payments, which must add up to the total. ${STEP}`,
      inputSchema: apiInvoiceInput,
      annotations: PREVIEW,
    },
    (input) => run('preview_invoice', () => previewInvoice(db, asker, input)),
  );

  server.registerTool(
    'preview_void',
    {
      title: 'Prepare a void',
      description: `Void an authorized document, by id or access key. SRI voids it first: it must already be voided on the SRI portal. ${STEP}`,
      inputSchema: voidPreviewInput,
      annotations: PREVIEW,
    },
    (input) => run('preview_void', () => previewVoid(db, asker, input)),
  );

  server.registerTool(
    'preview_payment',
    {
      title: 'Prepare a payment received',
      description: `Record a payment received for an invoice (its documentId): amount, SRI payment method code, date (YYYY-MM-DD, default today) and a reference. ${STEP}`,
      inputSchema: paymentInput,
      annotations: PREVIEW,
    },
    (input) => run('preview_payment', () => previewPayment(db, asker, input)),
  );

  server.registerTool(
    'preview_stock_adjustment',
    {
      title: 'Prepare a stock adjustment',
      description: `Goods in (found, given) or out (lost, broken, used) of a warehouse, with the reason. ${STEP}`,
      inputSchema: adjustmentInput,
      annotations: PREVIEW,
    },
    (input) => run('preview_stock_adjustment', () => previewStockAdjustment(db, asker, input)),
  );

  server.registerTool(
    'confirm_action',
    {
      title: 'Confirm a prepared action',
      description:
        'Runs what a preview prepared, once, within 10 minutes. Call it only after the user has seen the preview and said yes.',
      inputSchema: confirmInput,
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    (input) => run('confirm_action', () => confirmAction(db, asker, input, call.deps.actions)),
  );
}

type Runner = (
  tool: string,
  fn: () => Promise<unknown>,
) => Promise<ReturnType<typeof text> | ReturnType<typeof refusal>>;

// One line a call (ADR-060): the tool, outcome and duration, never arguments or results. A
// refusal is an answer to the assistant, not our failure.
function runnerFor(call: Call): Runner {
  const { ctx, deps } = call;
  return async (tool, fn) => {
    const started = Date.now();
    const line = (outcome: string) => ({
      event: 'mcp.call' as const,
      operation: tool,
      outcome,
      durationMs: Date.now() - started,
      tenantId: ctx.tenantId,
      ...(ctx.userId ? { userId: ctx.userId } : {}),
    });
    try {
      const result = text(await fn());
      deps.logger.info('MCP tool call', line('ok'));
      return result;
    } catch (error) {
      if (isDomainError(error)) {
        deps.logger.info('MCP tool call', line(error.code));
        return refusal(error.code, error.message);
      }
      if (error instanceof Error && error.name === 'ZodError') {
        deps.logger.info('MCP tool call', line('INVALID_INPUT'));
        return refusal('INVALID_INPUT', error.message);
      }
      deps.logger.error('MCP tool call failed', { ...line('error'), err: error });
      throw error;
    }
  };
}

export function buildMcpServer(call: Call): McpServer {
  const server = new McpServer(
    { name: 'comprobify', version: '1.0.0' },
    {
      // The tools never change under a connection. Said otherwise, an assistant keeps a stream open
      // to hear of it, which holds the web's shutdown (ADR-088).
      capabilities: { tools: { listChanged: false } },
      instructions:
        'Comprobify is an ERP for Ecuadorian companies built around SRI electronic invoicing. This connection acts as one user on one company, with that user’s permissions. Call whoami first. Amounts are strings in US dollars; dates are YYYY-MM-DD in Ecuador time.',
    },
  );
  const run = runnerFor(call);
  registerReadTools(server, call, run);
  // Operating needs the grant's scope and the plan's MCP_WRITE; the user's permissions still
  // apply to each action.
  if (call.scopes.includes('mcp:write') && hasFeature(call.ctx, 'MCP_WRITE'))
    registerWriteTools(server, call, run);
  return server;
}

// A JSON-RPC error with the challenge that sends the assistant back to authorization.
const unauthorized = (resource: string, description: string) =>
  new Response(
    JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: description }, id: null }),
    {
      status: 401,
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': `Bearer error="invalid_token", error_description="${description}", resource_metadata="${new URL(resource).origin}/.well-known/oauth-protected-resource${new URL(resource).pathname}"`,
      },
    },
  );

const jsonRpcError = (status: number, message: string, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

// An access token, not another JWT signed with the same keys (Better Auth 1.7 leaves the
// header's type to the resource server).
const isAccessToken = (request: Request) => {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  try {
    const header = JSON.parse(Buffer.from(token.split('.')[0] ?? '', 'base64url').toString()) as {
      typ?: unknown;
    };
    return header.typ === 'at+jwt';
  } catch {
    return false;
  }
};

const stringClaim = (claims: Record<string, unknown>, name: string) =>
  typeof claims[name] === 'string' ? claims[name] : null;

export function createMcpEndpoint(deps: McpDeps): (request: Request) => Promise<Response> {
  const handler = createMcpHandler(
    (context) => buildMcpServer(context.authInfo?.extra?.call as Call),
    {
      onerror: (error) => deps.logger.error('MCP handler error', { event: 'mcp.call', err: error }),
    },
  );
  return requireMcpAuth(
    deps.auth,
    async (request, claims) => {
      if (!isAccessToken(request)) return unauthorized(deps.resource, 'Not an access token');
      const userId = stringClaim(claims, 'sub');
      const clientId = stringClaim(claims, 'azp');
      const tenantId = stringClaim(claims, TENANT_CLAIM);
      if (!userId || !clientId || !tenantId)
        return unauthorized(deps.resource, 'The token names no company');
      // Revoked, or the user left the company: the token stops working before it expires.
      const grant = await findAssistantGrant(deps.db.identity, { userId, clientId, tenantId });
      if (!grant) return unauthorized(deps.resource, 'The grant was revoked');
      let ctx: ActorContext;
      try {
        ctx = await resolveActor(deps.db, { userId, tenantId, clock: deps.clock });
      } catch (error) {
        if (isDomainError(error, 'NOT_A_MEMBER'))
          return unauthorized(deps.resource, 'No longer a member of the company');
        throw error;
      }
      if (!hasFeature(ctx, 'MCP_READ'))
        return jsonRpcError(403, "The company's plan no longer includes the AI connection");
      const tokenScopes = (stringClaim(claims, 'scope') ?? '').split(' ');
      const scopes = grant.scopes.filter((scope) => tokenScopes.includes(scope));
      const decision = await deps.limiter.take(ctx, grant.id);
      if (!decision.allowed)
        return jsonRpcError(429, 'Too many requests', {
          'Retry-After': String(decision.resetSeconds),
        });
      // A person, never a key: the activity log names the assistant they acted through.
      const actor: ActorContext = {
        ...ctx,
        userId,
        apiKeyId: undefined,
        assistant: grant.assistant,
      };
      const call: Call = { ctx: actor, clientId, scopes, deps };
      return handler.fetch(request, {
        authInfo: {
          token: '',
          clientId,
          scopes,
          resource: new URL(deps.resource),
          extra: { call },
        },
      });
    },
    { resource: deps.resource },
  );
}
