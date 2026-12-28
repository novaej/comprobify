import { z } from 'zod';
import { CATALOGS, catalogSchema } from './catalogs';
import { apiCreditNoteInput, apiGuideInput, apiInvoiceInput, apiVoidInput } from './issuing';
import { problemSchema } from './problems';
import {
  clientPageSchema,
  clientSchema,
  clientsQuery,
  documentPageSchema,
  documentSchema,
  documentsQuery,
  meSchema,
  productPageSchema,
  productSchema,
  productsQuery,
} from './v1';

// ADR-067: the OpenAPI 3.1 document, built from the same Zod schemas the endpoints parse and
// answer with, so the two can't drift. Served at /v1/openapi.json and drawn on the docs site.

type Endpoint = {
  method: 'get' | 'post';
  path: string;
  summary: string;
  // The scope it needs; none for /v1/me and the catalogues, which any key may call.
  scope: string | null;
  query?: z.ZodObject;
  // A path parameter's name and what it holds.
  param?: { name: string; description: string };
  // A POST's JSON body.
  body?: z.ZodType;
  // The success status: 200, or 202 for what SRI or the email queue finishes later.
  status?: 200 | 202;
  // A JSON answer, or a file's media type.
  response: z.ZodType | 'application/pdf' | 'application/xml';
};

const documentParam = {
  name: 'id',
  description: 'The document id, or an access key it has or had',
};
const issuing =
  'Numbered, signed and queued for SRI in one transaction; follow its status at /v1/documents/{id}. Send an Idempotency-Key to retry safely: the same key and body return the same document.';

export const API_V1_ENDPOINTS: Endpoint[] = [
  {
    method: 'get',
    path: '/v1/me',
    summary: 'The key, its company and its issue points',
    scope: null,
    response: meSchema,
  },
  {
    method: 'get',
    path: '/v1/catalogs/{catalog}',
    summary: `SRI's codes with their names: ${CATALOGS.join(', ')}`,
    scope: null,
    param: { name: 'catalog', description: CATALOGS.join(', ') },
    response: catalogSchema,
  },
  {
    method: 'post',
    path: '/v1/invoices',
    summary: `Issue an invoice. ${issuing}`,
    scope: 'documents.issue',
    body: apiInvoiceInput,
    status: 202,
    response: documentSchema,
  },
  {
    method: 'post',
    path: '/v1/credit-notes',
    summary: `Issue a credit note for an authorized invoice. ${issuing}`,
    scope: 'documents.issue',
    body: apiCreditNoteInput,
    status: 202,
    response: documentSchema,
  },
  {
    method: 'post',
    path: '/v1/delivery-guides',
    summary: `Issue a guía de remisión, for an invoice or on its own. ${issuing}`,
    scope: 'documents.issue',
    body: apiGuideInput,
    status: 202,
    response: documentSchema,
  },
  {
    method: 'get',
    path: '/v1/documents',
    summary: 'Documents, newest first',
    scope: 'documents.read',
    query: documentsQuery,
    response: documentPageSchema,
  },
  {
    method: 'get',
    path: '/v1/documents/{id}',
    summary: 'A document, by id or by its 49-digit access key',
    scope: 'documents.read',
    param: documentParam,
    response: documentSchema,
  },
  {
    method: 'get',
    path: '/v1/documents/{id}/ride',
    summary: 'The RIDE, the PDF of an authorized document',
    scope: 'documents.read',
    param: documentParam,
    response: 'application/pdf',
  },
  {
    method: 'get',
    path: '/v1/documents/{id}/xml',
    summary: "SRI's authorization once there is one, the signed document before",
    scope: 'documents.read',
    param: documentParam,
    response: 'application/xml',
  },
  {
    method: 'post',
    path: '/v1/documents/{id}/void',
    summary:
      "Record a document voided on SRI's portal, after checking it with SRI. Accepts an Idempotency-Key.",
    scope: 'documents.void',
    param: documentParam,
    body: apiVoidInput,
    response: documentSchema,
  },
  {
    method: 'post',
    path: '/v1/documents/{id}/email',
    summary: "Send the buyer's copy again. Accepts an Idempotency-Key.",
    scope: 'documents.issue',
    param: documentParam,
    status: 202,
    response: z.object({ queued: z.literal(true) }),
  },
  {
    method: 'get',
    path: '/v1/clients',
    summary: 'Clients, oldest first',
    scope: 'clients.read',
    query: clientsQuery,
    response: clientPageSchema,
  },
  {
    method: 'get',
    path: '/v1/clients/{id}',
    summary: 'A client',
    scope: 'clients.read',
    param: { name: 'id', description: 'The client id' },
    response: clientSchema,
  },
  {
    method: 'get',
    path: '/v1/products',
    summary: 'Products and services, oldest first',
    scope: 'catalog.read',
    query: productsQuery,
    response: productPageSchema,
  },
  {
    method: 'get',
    path: '/v1/products/{id}',
    summary: 'A product or service',
    scope: 'catalog.read',
    param: { name: 'id', description: 'The product id' },
    response: productSchema,
  },
];

// Without its `$schema`: OpenAPI 3.1 already says which dialect it speaks.
const json = (schema: z.ZodType, io: 'input' | 'output') => {
  const out: Record<string, unknown> = z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  delete out.$schema;
  return out;
};

const problemResponse = (description: string) => ({
  description,
  content: { 'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } } },
});

export function openApiDocument(serverUrl: string, version: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const endpoint of API_V1_ENDPOINTS) {
    const parameters = [
      ...(endpoint.param
        ? [
            {
              name: endpoint.param.name,
              in: 'path',
              required: true,
              description: endpoint.param.description,
              schema: { type: 'string' },
            },
          ]
        : []),
      ...Object.entries(endpoint.query?.shape ?? {}).map(([name, field]) => ({
        name,
        in: 'query',
        required: false,
        schema: json(field as z.ZodType, 'input'),
      })),
      ...(endpoint.method === 'post'
        ? [
            {
              name: 'Idempotency-Key',
              in: 'header',
              required: false,
              schema: { type: 'string', maxLength: 100 },
            },
          ]
        : []),
    ];
    const success =
      typeof endpoint.response === 'string'
        ? { [endpoint.response]: { schema: { type: 'string', format: 'binary' } } }
        : { 'application/json': { schema: json(endpoint.response, 'output') } };
    (paths[endpoint.path] ??= {})[endpoint.method] = {
      summary: endpoint.summary,
      ...(endpoint.scope ? { description: `Needs the \`${endpoint.scope}\` scope.` } : {}),
      parameters,
      ...(endpoint.body
        ? {
            requestBody: {
              required: endpoint.path !== '/v1/documents/{id}/void',
              content: { 'application/json': { schema: json(endpoint.body, 'input') } },
            },
          }
        : {}),
      responses: {
        [endpoint.status ?? 200]: {
          description: endpoint.status === 202 ? 'Accepted' : 'OK',
          content: success,
        },
        401: problemResponse('No key, or a key that is revoked, expired or unknown'),
        403: problemResponse(
          'The plan lacks the API or the document type, or the key lacks the scope',
        ),
        ...(endpoint.param ? { 404: problemResponse('Not found') } : {}),
        ...(endpoint.method === 'post'
          ? {
              409: problemResponse(
                'Out of quota, or the Idempotency-Key was used for another request',
              ),
            }
          : {}),
        422: problemResponse('A field or parameter is not valid, or a rule refused the request'),
        429: problemResponse('Over the rate limit; wait Retry-After seconds'),
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Comprobify API',
      version,
      description:
        'Electronic invoicing for Ecuador. Authenticate with `Authorization: Bearer <key>`: a `cpk_test_` key acts on the test copy, a `cpk_live_` key on the real company.',
    },
    servers: [{ url: serverUrl }],
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
      schemas: { Problem: json(problemSchema, 'output') },
    },
    paths,
  };
}

// ADR-075: the docs site's copy, as `pnpm docs:openapi` writes it and a test compares it. Its
// server is where /v1 answers today; it moves with API_URL.
export const openApiDocsCopy = () =>
  `${JSON.stringify(openApiDocument('https://api.comprobify.com', 'v1'), null, 2)}\n`;
