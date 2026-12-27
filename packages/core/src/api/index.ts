// ADR-067: the public API's core. Endpoints in apps/web stay thin adapters over these.
export { apiRateLimit, DEFAULT_API_RATE_LIMIT, postgresRateLimiter } from './limits';
export type { ApiRateLimiter, RateDecision } from './limits';
export {
  ERROR_DOCS,
  problem,
  problemOf,
  problemSchema,
  problemStatus,
  PROBLEM_STATUS,
} from './problems';
export type { Problem } from './problems';
export {
  apiClient,
  apiClients,
  apiDocument,
  apiDocuments,
  apiMe,
  apiProduct,
  apiProducts,
  authenticateApiKey,
  clientsQuery,
  documentsQuery,
  productsQuery,
} from './v1';
export type { ApiClient, ApiDocument, ApiMe, ApiProduct } from './v1';
export {
  apiCreateCreditNote,
  apiCreateGuide,
  apiCreateInvoice,
  apiCreditNoteInput,
  apiDocumentFile,
  apiGuideInput,
  apiInvoiceInput,
  apiInvoicePreview,
  apiResendDocument,
  apiVoidDocument,
  apiVoidInput,
} from './issuing';
export type { ApiCreditNoteInput, ApiGuideInput, ApiInvoiceInput, ApiIssued } from './issuing';
export {
  API_IDEMPOTENCY_PRUNE_BATCH,
  idempotencyKeyOf,
  pruneApiIdempotency,
  withIdempotency,
} from './idempotency';
export type { ApiAnswer } from './idempotency';
export { apiCatalog, CATALOGS } from './catalogs';
export type { ApiCatalog, CatalogName } from './catalogs';
export { API_V1_ENDPOINTS, openApiDocsCopy, openApiDocument } from './openapi';
