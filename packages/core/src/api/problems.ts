import { z } from 'zod';
import { isDomainError } from '../kernel';

// ADR-067: errors as RFC 7807 problems. `code` is the DomainError's, the contract a client
// switches on; `detail` is for the person reading the log.
export const ERROR_DOCS = 'https://docs.comprobify.com/api/errors/';

export const problemSchema = z.object({
  type: z.url(),
  code: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  // A refused body or query: each field's path and what is wrong with it.
  errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type Problem = z.infer<typeof problemSchema>;

// Codes that aren't a broken business rule (422). A test fails if a code that sounds like one of
// these (…NOT_FOUND, …FORBIDDEN, LIMIT…, QUOTA…) ships without a status here.
export const PROBLEM_STATUS: Record<string, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  FEATURE_NOT_ENABLED: 403,
  DOCUMENT_TYPE_NOT_ENABLED: 403,
  ISSUE_POINT_FORBIDDEN: 403,
  ISSUE_POINT_NOT_ALLOWED: 403,
  API_KEY_SCOPE_NOT_ALLOWED: 403,
  ACCOUNT_PAST_DUE: 403,
  ACCOUNT_SUSPENDED: 403,
  AGREEMENTS_PENDING: 403,
  NOT_LIVE: 403,
  // ADR-084: a test key's member whose Pruebas was closed.
  TEST_COPY_NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  // Named in the body, not the path: the request is wrong, the URL isn't.
  ISSUE_POINT_NOT_FOUND: 422,
  ROUTE_NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  BODY_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  LIMIT_REACHED: 409,
  PROOF_LIMIT_REACHED: 409,
  QUOTA_EXCEEDED: 409,
  QUOTA_UNLIMITED: 409,
  IDEMPOTENCY_CONFLICT: 409,
  IDEMPOTENCY_IN_PROGRESS: 409,
  VALIDATION_FAILED: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  SRI_UNAVAILABLE: 503,
};

const TITLES: Record<number, string> = {
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not found',
  405: 'Method not allowed',
  413: 'Content too large',
  415: 'Unsupported media type',
  409: 'Conflict',
  422: 'Unprocessable content',
  429: 'Too many requests',
  500: 'Internal error',
  503: 'Service unavailable',
};

// Any code naming a missing thing is a 404 (INVOICE_NOT_FOUND, PLAN_NOT_FOUND, …); the rest 422.
export function problemStatus(code: string): number {
  return PROBLEM_STATUS[code] ?? (code.endsWith('_NOT_FOUND') ? 404 : 422);
}

export function problem(code: string, detail?: string, errors?: Problem['errors']): Problem {
  const status = problemStatus(code);
  return {
    type: `${ERROR_DOCS}${code}`,
    code,
    title: TITLES[status] ?? 'Error',
    status,
    ...(detail ? { detail } : {}),
    ...(errors ? { errors } : {}),
  };
}

// What a thrown error becomes. Null means ours, not the request's: a 500 the caller logs.
// By shape, not instanceof: Next may bundle zod more than once (mistake 25).
const isZodError = (error: unknown): error is z.ZodError =>
  error instanceof Error &&
  error.name === 'ZodError' &&
  Array.isArray((error as z.ZodError).issues);

export function problemOf(error: unknown): Problem | null {
  if (isZodError(error))
    return problem(
      'VALIDATION_FAILED',
      'The request has fields that are missing or not valid',
      error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    );
  if (isDomainError(error)) return problem(error.code, error.message);
  return null;
}
