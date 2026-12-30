import { z } from 'zod';

const appEnv = z.enum(['local', 'staging', 'production']);
const logLevel = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']);
const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');
// ADR-054: what one process may hold of Postgres's connections, its queries' pool and pg-boss's
// together. The processes' budgets add up to the cluster's limit, so none is refused a connection.
const connections = (min: number, fallback: number) =>
  z.coerce.number().int().min(min).max(200).default(fallback);

const sharedShape = {
  APP_ENV: appEnv,
  LOG_LEVEL: logLevel.default('info'),
  // pretty needs pino-pretty, a dev dependency the image leaves out.
  LOG_FORMAT: z.enum(['json', 'pretty']).default('json'),
  BETTERSTACK_SOURCE_TOKEN: z.string().optional(),
  // The source's own ingesting host, from its Configure page: Better Stack has no default address.
  BETTERSTACK_INGESTING_HOST: z.string().trim().min(1).optional(),
  SENTRY_DSN: z.url().optional(),
  // The commit the image was built from (Dockerfile); empty, so unset, when built without it.
  SENTRY_RELEASE: z.string().optional(),
};

const runtimeShape = {
  ...sharedShape,
  DATABASE_URL: postgresUrl,
  SRI_MOCK_MODE: flag.default(false),
};

// Email (ADR-015). mailgun sends, log writes to the log (local only: links carry tokens),
// none sends nothing. Unset: mailgun with keys, log locally without them.
const mailShape = {
  EMAIL_PROVIDER: z.enum(['mailgun', 'log', 'none']).optional(),
  MAILGUN_API_KEY: z.string().optional(),
  MAILGUN_DOMAIN: z.string().optional(),
  MAILGUN_REGION: z.enum(['us', 'eu']).default('us'),
  // On MAILGUN_DOMAIN: from any other, Mailgun shows a sender of its own and mail lands in spam.
  EMAIL_FROM: z.string().default('Comprobify <no-reply@mg.comprobify.com>'),
  // The buyer's copy of a document; EMAIL_FROM when unset.
  EMAIL_FROM_DOCUMENTS: z.string().optional(),
  // Every email to this one address instead, for a copy of real data. Refused in production.
  EMAIL_REDIRECT_TO: z.email().optional(),
};

function refuseMockInProduction(
  env: { APP_ENV: string; SRI_MOCK_MODE: boolean },
  ctx: z.RefinementCtx,
): void {
  if (env.APP_ENV === 'production' && env.SRI_MOCK_MODE) {
    ctx.addIssue({
      code: 'custom',
      path: ['SRI_MOCK_MODE'],
      message: 'must be false when APP_ENV is production',
    });
  }
}

type MailEnv = {
  APP_ENV: string;
  EMAIL_PROVIDER?: 'mailgun' | 'log' | 'none' | undefined;
  MAILGUN_API_KEY?: string | undefined;
  MAILGUN_DOMAIN?: string | undefined;
  EMAIL_FROM: string;
  EMAIL_FROM_DOCUMENTS?: string | undefined;
  EMAIL_REDIRECT_TO?: string | undefined;
};

// The provider the worker uses, once the env is valid.
export function emailProviderOf(
  env: Pick<MailEnv, 'EMAIL_PROVIDER' | 'MAILGUN_API_KEY' | 'MAILGUN_DOMAIN'>,
): 'mailgun' | 'log' | 'none' {
  if (env.EMAIL_PROVIDER) return env.EMAIL_PROVIDER;
  return env.MAILGUN_API_KEY && env.MAILGUN_DOMAIN ? 'mailgun' : 'log';
}

function checkMail(env: MailEnv, ctx: z.RefinementCtx): void {
  const provider = emailProviderOf(env);
  if (provider === 'mailgun')
    for (const name of ['MAILGUN_API_KEY', 'MAILGUN_DOMAIN'] as const) {
      if (!env[name])
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: 'is required to send through Mailgun',
        });
    }
  if (provider === 'mailgun' && env.MAILGUN_DOMAIN)
    for (const name of ['EMAIL_FROM', 'EMAIL_FROM_DOCUMENTS'] as const) {
      const from = env[name];
      const address = from && (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
      if (address && !address.endsWith(`@${env.MAILGUN_DOMAIN.toLowerCase()}`))
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: 'must be an address on MAILGUN_DOMAIN',
        });
    }
  if (provider === 'log' && env.APP_ENV !== 'local')
    ctx.addIssue({
      code: 'custom',
      path: env.EMAIL_PROVIDER ? ['EMAIL_PROVIDER'] : ['MAILGUN_API_KEY'],
      message: env.EMAIL_PROVIDER
        ? 'log is local only: it writes links with tokens to the log'
        : 'is required outside local (or set EMAIL_PROVIDER=none)',
    });
  if (env.EMAIL_REDIRECT_TO && env.APP_ENV === 'production')
    ctx.addIssue({
      code: 'custom',
      path: ['EMAIL_REDIRECT_TO'],
      message: "must be unset in production: it would divert real buyers' invoices",
    });
}

// AES-256-GCM key for each company's stored certificate private key (FR-ONB-3); it never
// signs. The worker decrypts a company's key with it for that company's re-issues (FR-DOC-6).
const certificateKey = z.string().regex(/^[0-9a-fA-F]{64}$/, 'must be 64 hex characters');
const authSecret = z.string().min(32);
const LOCAL_SEED_PASSWORD = 'comprobify-demo';

// SRI's services (ADR-014): the worker sends and asks, the web asks when voiding. The URLs default, in core, to SRI's own.
const sriShape = {
  SRI_TEST_URL: z.url().optional(),
  SRI_PRODUCTION_URL: z.url().optional(),
  SRI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(20_000),
};

// What issuing a document needs from the deployment: the operator's RUC, printed as "RUC
// Proveedor" (Anexo 26), and the most a consumidor final invoice may total (FR-DOC-9, in
// dollars). The worker issues too, for batches (ADR-026).
const operatorRuc = z
  .string()
  .regex(/^[0-9]{13}$/, 'must be 13 digits')
  .optional();
const consumerFinalMaxAmount = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,2})?$/, 'must be an amount such as 50.00')
  .default('50.00');

// FR-BILL-3 (ADR-033): card payments through Payphone, optional. Without the token and store id
// they are refused and transfers carry on. The web starts and confirms charges; the worker's
// sweep asks again about the ones whose answer was lost.
const payphoneShape = {
  PAYPHONE_TOKEN: z.string().min(20).optional(),
  PAYPHONE_STORE_ID: z.string().min(1).optional(),
  PAYPHONE_API_URL: z.url().default('https://paymentbox.payphonetodoesposible.com'),
  PAYPHONE_CONFIRM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30_000).default(10_000),
};

// FR-BILL-3: the operator's account a company transfers to, shown beside each payment. All five
// or none; without them the page asks the company to contact support for the details.
const BANK_KEYS = [
  'BANK_TRANSFER_BANK_NAME',
  'BANK_TRANSFER_ACCOUNT_TYPE',
  'BANK_TRANSFER_ACCOUNT_NUMBER',
  'BANK_TRANSFER_ACCOUNT_HOLDER',
  'BANK_TRANSFER_IDENTIFICATION',
] as const;
const bankShape = Object.fromEntries(
  BANK_KEYS.map((key) => [key, z.string().trim().min(1).max(120).optional()]),
) as Record<(typeof BANK_KEYS)[number], z.ZodOptional<z.ZodString>>;

function requireBankDetails(
  env: Partial<Record<(typeof BANK_KEYS)[number], string | undefined>>,
  ctx: z.RefinementCtx,
): void {
  const set = BANK_KEYS.filter((key) => env[key]);
  if (set.length > 0 && set.length < BANK_KEYS.length)
    ctx.addIssue({
      code: 'custom',
      path: [BANK_KEYS.find((key) => !env[key])!],
      message: 'the BANK_TRANSFER_* variables are set together, or none',
    });
}

// A rotation needs a new secret: the same one twice would give Better Auth one version twice.
function distinctAuthSecrets(
  env: { AUTH_SECRET: string; AUTH_SECRET_PREVIOUS?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  if (env.AUTH_SECRET_PREVIOUS === env.AUTH_SECRET)
    ctx.addIssue({
      code: 'custom',
      path: ['AUTH_SECRET_PREVIOUS'],
      message: 'must differ from AUTH_SECRET',
    });
}

// The client refuses a token without its source's host, and logging would stop (ADR-008).
function requireBetterstackPair(
  env: {
    BETTERSTACK_SOURCE_TOKEN?: string | undefined;
    BETTERSTACK_INGESTING_HOST?: string | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  if (Boolean(env.BETTERSTACK_SOURCE_TOKEN) !== Boolean(env.BETTERSTACK_INGESTING_HOST))
    ctx.addIssue({
      code: 'custom',
      path: ['BETTERSTACK_INGESTING_HOST'],
      message:
        'BETTERSTACK_SOURCE_TOKEN and BETTERSTACK_INGESTING_HOST are set together, or neither',
    });
}

function requirePayphonePair(
  env: { PAYPHONE_TOKEN?: string | undefined; PAYPHONE_STORE_ID?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  if (Boolean(env.PAYPHONE_TOKEN) !== Boolean(env.PAYPHONE_STORE_ID))
    ctx.addIssue({
      code: 'custom',
      path: ['PAYPHONE_STORE_ID'],
      message: 'PAYPHONE_TOKEN and PAYPHONE_STORE_ID are set together, or neither',
    });
}

function requireOperatorRuc(
  env: { APP_ENV: string; OPERATOR_RUC?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  if (env.APP_ENV === 'production' && !env.OPERATOR_RUC) {
    ctx.addIssue({
      code: 'custom',
      path: ['OPERATOR_RUC'],
      message: 'is required when APP_ENV is production (printed as "RUC Proveedor")',
    });
  }
}

export const webEnvSchema = z
  .object({
    ...runtimeShape,
    ...sriShape,
    APP_URL: z.url(),
    // ADR-048: the public pages' own address (comprobify.com) when they live apart from the app
    // (app.comprobify.com). Unset, one host serves both, as locally.
    LANDING_URL: z.url().optional(),
    // ADR-067: the public API's own address (api.comprobify.com), which answers only /v1. Unset,
    // one host serves it with everything else, as locally.
    API_URL: z.url().optional(),
    // Signs session cookies and tokens, and encrypts two-step secrets. Rotating it signs everyone
    // out once (ADR-082).
    AUTH_SECRET: authSecret,
    // During a rotation only: the secret being replaced, still read, never written (ADR-082).
    AUTH_SECRET_PREVIOUS: authSecret.optional(),
    CERT_ENCRYPTION_KEY: certificateKey,
    // During a key rotation only: the key being replaced, still read, never written (ADR-052).
    CERT_ENCRYPTION_KEY_PREVIOUS: certificateKey.optional(),
    // Off until the owner approves the legal texts (docs/legal/review-notes.md).
    AGREEMENTS_ENABLED: flag.default(false),
    // Whether anyone may create an account, and see the prices (ADR-059). Production states it;
    // unset elsewhere means open. Invitations work either way.
    SIGN_UP_OPEN: flag.optional(),
    // The operator named in the legal texts; required once agreements are on.
    OPERATOR_NAME: z.string().optional(),
    OPERATOR_RUC: operatorRuc,
    OPERATOR_ADDRESS: z.string().optional(),
    SUPPORT_EMAIL: z.email().optional(),
    // WhatsApp number on the public support page, with country code (+593…); optional.
    SUPPORT_PHONE: z
      .string()
      .regex(/^\+?[0-9][0-9 ()-]{6,20}$/, 'must be a phone number, like +593 99 123 4567')
      .optional(),
    CONSUMER_FINAL_MAX_AMOUNT: consumerFinalMaxAmount,
    WEB_DATABASE_CONNECTIONS: connections(3, 8),
    // Mailgun's "HTTP webhook signing key" (Sending → Webhooks), which signs each delivery event
    // (ADR-066). Unset, the webhook answers 404 and the email log shows no delivery.
    MAILGUN_WEBHOOK_SIGNING_KEY: z.string().min(16).optional(),
    ...payphoneShape,
    ...bankShape,
  })
  .superRefine((env, ctx) => {
    refuseMockInProduction(env, ctx);
    requireOperatorRuc(env, ctx);
    requirePayphonePair(env, ctx);
    requireBankDetails(env, ctx);
    requireBetterstackPair(env, ctx);
    distinctAuthSecrets(env, ctx);
    if (env.APP_ENV === 'production' && env.SIGN_UP_OPEN === undefined)
      ctx.addIssue({
        code: 'custom',
        path: ['SIGN_UP_OPEN'],
        message: 'is required when APP_ENV is production: true or false',
      });
    if (!env.AGREEMENTS_ENABLED) return;
    for (const name of [
      'OPERATOR_NAME',
      'OPERATOR_RUC',
      'OPERATOR_ADDRESS',
      'SUPPORT_EMAIL',
    ] as const) {
      if (!env[name])
        ctx.addIssue({
          code: 'custom',
          path: [name],
          message: 'is required when AGREEMENTS_ENABLED is true',
        });
    }
  });

export const workerEnvSchema = z
  .object({
    ...runtimeShape,
    ...mailShape,
    ...sriShape,
    // Billing emails link back to the app (ADR-032).
    APP_URL: z.url(),
    CERT_ENCRYPTION_KEY: certificateKey,
    // During a key rotation only: the key being replaced, still read, never written (ADR-052).
    CERT_ENCRYPTION_KEY_PREVIOUS: certificateKey.optional(),
    OPERATOR_RUC: operatorRuc,
    CONSUMER_FINAL_MAX_AMOUNT: consumerFinalMaxAmount,
    WORKER_DATABASE_CONNECTIONS: connections(4, 9),
    // ADR-069: a restored copy of real data sets it, so the endpoints it holds are never called.
    // Deliveries wait in the queue instead of failing; set back to false, they go.
    WEBHOOKS_DISABLED: flag.default(false),
    ...payphoneShape,
  })
  .superRefine((env, ctx) => {
    refuseMockInProduction(env, ctx);
    requireOperatorRuc(env, ctx);
    requirePayphonePair(env, ctx);
    checkMail(env, ctx);
    requireBetterstackPair(env, ctx);
  });

export const migrateEnvSchema = z
  .object({
    ...sharedShape,
    MIGRATION_DATABASE_URL: postgresUrl,
  })
  .superRefine(requireBetterstackPair);

// ADR-049: one factura issued outside Comprobify, read back from SRI by its access key.
export const sriInvoiceImportEnvSchema = z.object({
  ...sharedShape,
  DATABASE_URL: postgresUrl,
  ...sriShape,
});

// `pnpm catalog:apply`: the launch catalog through the platform area's functions. Its notices,
// if a change reaches paying companies, link to the app.
export const catalogApplyEnvSchema = z.object({
  ...sharedShape,
  DATABASE_URL: postgresUrl,
  APP_URL: z.url(),
});

// ADR-082: re-encrypting what Better Auth encrypted under the current AUTH_SECRET, from the
// worker's image.
export const authSecretRotationEnvSchema = z
  .object({
    ...sharedShape,
    DATABASE_URL: postgresUrl,
    AUTH_SECRET: authSecret,
    AUTH_SECRET_PREVIOUS: authSecret.optional(),
  })
  .superRefine(distinctAuthSecrets);

// ADR-052: re-encrypting the stored certificate keys under the current key, from the worker's image.
export const certKeyRotationEnvSchema = z.object({
  ...sharedShape,
  DATABASE_URL: postgresUrl,
  CERT_ENCRYPTION_KEY: certificateKey,
  CERT_ENCRYPTION_KEY_PREVIOUS: certificateKey.optional(),
});

// `pnpm db:seed` (ADR-086): made-up companies, never in production. It answers for SRI itself, but
// the worker that runs on them later must be on the mock too.
export const seedEnvSchema = z
  .object({
    ...sharedShape,
    DATABASE_URL: postgresUrl,
    // Only to make an account super admin, which the app's role can't.
    MIGRATION_DATABASE_URL: postgresUrl,
    APP_URL: z.url(),
    AUTH_SECRET: authSecret,
    CERT_ENCRYPTION_KEY: certificateKey,
    SRI_MOCK_MODE: flag.default(false),
    OPERATOR_RUC: operatorRuc,
    CONSUMER_FINAL_MAX_AMOUNT: consumerFinalMaxAmount,
    // Of every made-up account. The default is public, so only for a computer of one's own.
    SEED_PASSWORD: z.string().min(10).default(LOCAL_SEED_PASSWORD),
    // The operator's own company, if they want it there too. The .p12's path is from the repo's root.
    SEED_COMPANY_RUC: z
      .string()
      .regex(/^\d{13}$/, 'must be 13 digits')
      .optional(),
    SEED_COMPANY_NAME: z.string().min(1).max(300).optional(),
    SEED_COMPANY_P12: z.string().optional(),
    SEED_COMPANY_P12_PASSWORD: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.APP_ENV === 'production')
      ctx.addIssue({ code: 'custom', path: ['APP_ENV'], message: 'must not be production' });
    if (!env.SRI_MOCK_MODE)
      ctx.addIssue({ code: 'custom', path: ['SRI_MOCK_MODE'], message: 'must be true' });
    if (Boolean(env.SEED_COMPANY_RUC) !== Boolean(env.SEED_COMPANY_NAME))
      ctx.addIssue({
        code: 'custom',
        path: ['SEED_COMPANY_NAME'],
        message: 'SEED_COMPANY_RUC and SEED_COMPANY_NAME are set together, or neither',
      });
    if (env.SEED_COMPANY_P12 && !(env.SEED_COMPANY_RUC && env.SEED_COMPANY_P12_PASSWORD))
      ctx.addIssue({
        code: 'custom',
        path: ['SEED_COMPANY_P12'],
        message: 'needs SEED_COMPANY_RUC, SEED_COMPANY_NAME and SEED_COMPANY_P12_PASSWORD',
      });
    if (env.APP_ENV !== 'local' && env.SEED_PASSWORD === LOCAL_SEED_PASSWORD)
      ctx.addIssue({
        code: 'custom',
        path: ['SEED_PASSWORD'],
        message: 'is required outside local, and not the default',
      });
  });

// The Milestone 10 load test (ADR-053), from the worker's image on staging. It signs in to the web
// as its own account, so it reads AUTH_SECRET too. Never on production, and only on the mock SRI:
// a 10,000-invoice batch must not reach SRI's test service.
export const perfEnvSchema = z
  .object({
    ...runtimeShape,
    // The session cookie's name follows it: __Secure- on https, as the web expects.
    APP_URL: z.url(),
    AUTH_SECRET: z.string().min(32),
    CERT_ENCRYPTION_KEY: certificateKey,
    CERT_ENCRYPTION_KEY_PREVIOUS: certificateKey.optional(),
    OPERATOR_RUC: operatorRuc,
    CONSUMER_FINAL_MAX_AMOUNT: consumerFinalMaxAmount,
    // The web as the droplet's own network reaches it, past Cloudflare and Caddy.
    PERF_WEB_URL: z.url().default('http://web:3000'),
  })
  .superRefine((env, ctx) => {
    if (env.APP_ENV === 'production')
      ctx.addIssue({ code: 'custom', path: ['APP_ENV'], message: 'must not be production' });
    if (!env.SRI_MOCK_MODE)
      ctx.addIssue({ code: 'custom', path: ['SRI_MOCK_MODE'], message: 'must be true' });
  });

// Tests truncate and probe freely, so they can only run on a *_test database.
const testDatabaseUrl = postgresUrl.refine((url) => new URL(url).pathname.endsWith('_test'), {
  message: 'database name must end in _test',
});

export const testEnvSchema = z.object({
  TEST_DATABASE_URL: testDatabaseUrl,
  TEST_MIGRATION_DATABASE_URL: testDatabaseUrl,
});

// E2E runs leave their accounts and companies behind (nothing is deleted), so they get
// a database of their own, never the one used with `pnpm dev`.
const e2eDatabaseUrl = postgresUrl.refine((url) => new URL(url).pathname.endsWith('_e2e'), {
  message: 'database name must end in _e2e',
});

export const e2eEnvSchema = z.object({
  E2E_DATABASE_URL: e2eDatabaseUrl,
  E2E_MIGRATION_DATABASE_URL: e2eDatabaseUrl,
});

export type WebEnv = z.output<typeof webEnvSchema>;
export type WorkerEnv = z.output<typeof workerEnvSchema>;
export type MigrateEnv = z.output<typeof migrateEnvSchema>;
export type CertKeyRotationEnv = z.output<typeof certKeyRotationEnvSchema>;
export type AuthSecretRotationEnv = z.output<typeof authSecretRotationEnvSchema>;
export type SriInvoiceImportEnv = z.output<typeof sriInvoiceImportEnvSchema>;
export type CatalogApplyEnv = z.output<typeof catalogApplyEnvSchema>;
export type PerfEnv = z.output<typeof perfEnvSchema>;
export type TestEnv = z.output<typeof testEnvSchema>;
export type E2eEnv = z.output<typeof e2eEnvSchema>;

type Source = Record<string, string | undefined>;

export class InvalidEnvError extends Error {
  override readonly name = 'InvalidEnvError';
}

// Empty is unset: parseFloat('') is NaN (Appendix B lesson 9).
function dropEmpty(source: Source): Source {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value?.trim()));
}

function parseEnv<T extends z.ZodType>(schema: T, source: Source): z.output<T> {
  const result = schema.safeParse(dropEmpty(source));
  if (result.success) return result.data;

  // Names and rules only, never values.
  const problems = result.error.issues.map((issue) => {
    const name = issue.path.join('.');
    const rule = issue.code === 'invalid_type' ? 'is required' : issue.message;
    return `  ${name}: ${rule}`;
  });
  throw new InvalidEnvError(`Invalid environment:\n${problems.join('\n')}`);
}

export const loadWebEnv = (source: Source = process.env): WebEnv => parseEnv(webEnvSchema, source);

// The addresses the request proxy routes by (ADR-048, ADR-067), without the rest of the web env, which
// the proxy has no use for. Invalid or unset: one host for everything.
export function loadHostEnv(source: Source = process.env): {
  appUrl: string;
  landingUrl: string | null;
  apiUrl: string | null;
} {
  const result = z
    .object({ APP_URL: z.url(), LANDING_URL: z.url().optional(), API_URL: z.url().optional() })
    .safeParse(dropEmpty(source));
  if (!result.success) return { appUrl: '', landingUrl: null, apiUrl: null };
  return {
    appUrl: result.data.APP_URL,
    landingUrl: result.data.LANDING_URL ?? null,
    apiUrl: result.data.API_URL ?? null,
  };
}

// `next dev`, where React needs eval; `next start` and the image are 'production' (ADR-058).
export const isDevServer = (source: Source = process.env): boolean =>
  source.NODE_ENV === 'development';

export const loadWorkerEnv = (source: Source = process.env): WorkerEnv =>
  parseEnv(workerEnvSchema, source);

export const loadMigrateEnv = (source: Source = process.env): MigrateEnv =>
  parseEnv(migrateEnvSchema, source);

export const loadCertKeyRotationEnv = (source: Source = process.env): CertKeyRotationEnv =>
  parseEnv(certKeyRotationEnvSchema, source);
export const loadSeedEnv = (source: Source = process.env): z.output<typeof seedEnvSchema> =>
  parseEnv(seedEnvSchema, source);
export const loadAuthSecretRotationEnv = (source: Source = process.env): AuthSecretRotationEnv =>
  parseEnv(authSecretRotationEnvSchema, source);

export const loadSriInvoiceImportEnv = (source: Source = process.env): SriInvoiceImportEnv =>
  parseEnv(sriInvoiceImportEnvSchema, source);

export const loadCatalogApplyEnv = (source: Source = process.env): CatalogApplyEnv =>
  parseEnv(catalogApplyEnvSchema, source);
export const loadPerfEnv = (source: Source = process.env): PerfEnv =>
  parseEnv(perfEnvSchema, source);

export const loadTestEnv = (source: Source = process.env): TestEnv =>
  parseEnv(testEnvSchema, source);

export const loadE2eEnv = (source: Source = process.env): E2eEnv => parseEnv(e2eEnvSchema, source);
