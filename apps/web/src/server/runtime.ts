import 'server-only';
import { hostname } from 'node:os';
import { loadWebEnv, type WebEnv } from '@comprobify/config/env';
import { createLogger, type Logger } from '@comprobify/config/logger';
import {
  createAuth,
  createKeyCipher,
  createMockSri,
  createSriClient,
  createIdentity,
  sessionIdleMinutes,
  JOBS_CONNECTIONS,
  createJobs,
  createRateLimiter,
  systemClock,
  type AgreementParties,
  type Auth,
  type EmailLocale,
  type Identity,
  type RateLimiter,
  type IssueDeps,
  type Jobs,
  type SriClient,
  type KeyCipher,
  createPayphoneGateway,
  type NotifyDeps,
  type PayphoneDeps,
} from '@comprobify/core';
import { createDatabase, type Database } from '@comprobify/db';
import { nextCookies } from 'better-auth/next-js';

export type BankTransfer = {
  bankName: string;
  accountType: string;
  accountNumber: string;
  accountHolder: string;
  identification: string;
};

export type Runtime = {
  env: WebEnv;
  logger: Logger;
  db: Database;
  jobs: Jobs;
  identity: Identity;
  auth: Auth;
  // The same limiter identity uses, for the OAuth routes the web mounts (ADR-074).
  rateLimiter: RateLimiter;
  keyCipher: KeyCipher;
  // What createInvoice and correctInvoice need from config (FR-DOC-2, FR-DOC-9).
  issueDeps: IssueDeps;
  // Null when Payphone isn't set up: card payments are refused (ADR-033).
  payphoneDeps: PayphoneDeps;
  // What notifying a company needs: the queue and where emails link back to (ADR-036).
  notice: NotifyDeps;
  signUpOpen: boolean;
  // The operator's account for transfers; null when not configured.
  bankTransfer: BankTransfer | null;
  // For voiding: Consulta de validez (FR-DOC-8).
  sri: SriClient;
  // Null while the legal texts are under review (AGREEMENTS_ENABLED=false).
  agreementParties: AgreementParties | null;
  // The public privacy and terms pages, apart from acceptance: null until the operator's details
  // are all set, whether or not companies accept the texts yet.
  publicLegalParties: AgreementParties | null;
  // Shown on the public support page; either may be missing.
  support: { email: string | null; phone: string | null };
};

// On globalThis: Next bundles instrumentation and routes separately, so a
// module variable would give each its own pool and pg-boss.
const holder = globalThis as { comprobifyRuntime?: Promise<Runtime> };

async function start(): Promise<Runtime> {
  const env = loadWebEnv();
  const logger = createLogger({
    service: 'web',
    level: env.LOG_LEVEL,
    pretty: env.LOG_FORMAT === 'pretty',
    betterstackSourceToken: env.BETTERSTACK_SOURCE_TOKEN,
    betterstackIngestingHost: env.BETTERSTACK_INGESTING_HOST,
  });
  // ADR-054: the web's share of the cluster's connections, pg-boss's part included.
  const db = createDatabase({
    connectionString: env.DATABASE_URL,
    logger,
    maxConnections: env.WEB_DATABASE_CONNECTIONS - JOBS_CONNECTIONS.web,
  });
  await db.assertSafeConnection();
  const parties: AgreementParties | null =
    env.OPERATOR_NAME && env.OPERATOR_RUC && env.OPERATOR_ADDRESS && env.SUPPORT_EMAIL
      ? {
          operator: {
            name: env.OPERATOR_NAME,
            ruc: env.OPERATOR_RUC,
            address: env.OPERATOR_ADDRESS,
            supportEmail: env.SUPPORT_EMAIL,
          },
        }
      : null;
  // Web only sends (ADR-005).
  const jobs = createJobs({
    connectionString: env.DATABASE_URL,
    role: 'web',
    maxConnections: JOBS_CONNECTIONS.web,
    logger,
    // ADR-062: a job queued by a request carries its id, which the proxy set on it.
    requestTrace: async () => {
      try {
        const { headers } = await import('next/headers');
        return (await headers()).get('x-request-id') ?? undefined;
      } catch {
        // Outside a request (start-up, instrumentation): no trace to follow.
        return undefined;
      }
    },
  });
  await jobs.start();

  // Links point at our pages, which check on GET and consume on POST (FR-ONB-1).
  const link = (locale: EmailLocale, page: string, token: string) =>
    `${env.APP_URL}/${locale}/${page}?token=${encodeURIComponent(token)}`;
  const sendLink = async (
    to: string,
    locale: EmailLocale,
    template: 'verifyEmail' | 'resetPassword',
    url: string,
  ) => {
    await jobs.enqueueWithoutTransaction('email.send', { to, locale, template, params: { url } });
  };

  const auth = createAuth({
    db: db.identity,
    secret: env.AUTH_SECRET,
    previousSecret: env.AUTH_SECRET_PREVIOUS,
    appUrl: env.APP_URL,
    apiUrl: env.API_URL ?? null,
    emails: {
      verification: (to, locale, token) =>
        sendLink(to, locale, 'verifyEmail', link(locale, 'verify-email', token)),
      passwordReset: (to, locale, token) =>
        sendLink(to, locale, 'resetPassword', link(locale, 'reset-password', token)),
    },
    // Sets cookies from server actions; must stay last.
    plugins: [nextCookies()],
  });
  const rateLimiter = createRateLimiter(db.identity, () => systemClock.now(), logger);
  const identity = createIdentity({
    auth,
    db: db.identity,
    rateLimiter,
    clock: systemClock,
    idleMinutesFor: (tenantId) => sessionIdleMinutes(db, tenantId),
    signUpOpen: env.SIGN_UP_OPEN ?? true,
  });

  logger.info('Web started', { event: 'web.started' });
  const keyCipher = createKeyCipher(env.CERT_ENCRYPTION_KEY, env.CERT_ENCRYPTION_KEY_PREVIOUS);
  return {
    env,
    logger,
    db,
    jobs,
    identity,
    auth,
    rateLimiter,
    keyCipher,
    // ADR-014. The web's mock never sent anything, so it reads unknown keys as voided.
    sri: env.SRI_MOCK_MODE
      ? createSriClient({
          transport: createMockSri({ unknownKeys: 'VOIDED' }).transport,
          logger,
        })
      : createSriClient({
          baseUrls: {
            ...(env.SRI_TEST_URL ? { '1': env.SRI_TEST_URL } : {}),
            ...(env.SRI_PRODUCTION_URL ? { '2': env.SRI_PRODUCTION_URL } : {}),
          },
          timeoutMs: env.SRI_TIMEOUT_MS,
          logger,
        }),
    notice: { jobs, appUrl: env.APP_URL },
    // ADR-059: closed, the public pages offer no account and show no prices.
    signUpOpen: env.SIGN_UP_OPEN ?? true,
    bankTransfer: env.BANK_TRANSFER_BANK_NAME
      ? {
          bankName: env.BANK_TRANSFER_BANK_NAME,
          accountType: env.BANK_TRANSFER_ACCOUNT_TYPE!,
          accountNumber: env.BANK_TRANSFER_ACCOUNT_NUMBER!,
          accountHolder: env.BANK_TRANSFER_ACCOUNT_HOLDER!,
          identification: env.BANK_TRANSFER_IDENTIFICATION!,
        }
      : null,
    payphoneDeps: env.PAYPHONE_TOKEN
      ? {
          gateway: createPayphoneGateway({
            token: env.PAYPHONE_TOKEN,
            baseUrl: env.PAYPHONE_API_URL,
            timeoutMs: env.PAYPHONE_CONFIRM_TIMEOUT_MS,
            logger,
          }),
          token: env.PAYPHONE_TOKEN,
          storeId: env.PAYPHONE_STORE_ID!,
          production: env.APP_ENV === 'production',
          instance: hostname(),
        }
      : null,
    issueDeps: {
      jobs,
      keyCipher,
      appEnv: env.APP_ENV,
      providerRuc: env.OPERATOR_RUC ?? null,
      consumerFinalMaxAmount: env.CONSUMER_FINAL_MAX_AMOUNT,
    },
    support: { email: env.SUPPORT_EMAIL ?? null, phone: env.SUPPORT_PHONE ?? null },
    // Env validation guarantees these when agreements are on.
    agreementParties: env.AGREEMENTS_ENABLED ? parties : null,
    publicLegalParties: parties,
  };
}

// One per server process, started by instrumentation.ts.
export function getRuntime(): Promise<Runtime> {
  holder.comprobifyRuntime ??= start();
  return holder.comprobifyRuntime;
}
