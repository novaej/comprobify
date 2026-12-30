import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  e2eEnvSchema,
  emailProviderOf,
  InvalidEnvError,
  loadAuthSecretRotationEnv,
  loadE2eEnv,
  loadMigrateEnv,
  loadPerfEnv,
  loadSeedEnv,
  loadTestEnv,
  loadWebEnv,
  loadWorkerEnv,
  migrateEnvSchema,
  testEnvSchema,
  webEnvSchema,
  workerEnvSchema,
} from './env';

const worker = {
  APP_ENV: 'local',
  DATABASE_URL: 'postgres://app:secret-pw@localhost/db',
  APP_URL: 'http://localhost:3000',
  CERT_ENCRYPTION_KEY: 'a'.repeat(64),
};
const web = { ...worker, AUTH_SECRET: 'x'.repeat(32) };

const failure = (load: () => unknown): string => {
  try {
    load();
  } catch (error) {
    expect(error).toBeInstanceOf(InvalidEnvError);
    return (error as Error).message;
  }
  throw new Error('expected the env to be rejected');
};

describe('env loading', () => {
  it('applies defaults', () => {
    expect(loadWorkerEnv(worker)).toMatchObject({ LOG_LEVEL: 'info', SRI_MOCK_MODE: false });
  });

  it('treats empty and blank values as unset', () => {
    const env = loadWorkerEnv({ ...worker, LOG_LEVEL: '', SENTRY_DSN: '  ' });
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.SENTRY_DSN).toBeUndefined();
    // An image built without the commit has it set, and empty.
    expect(loadWorkerEnv({ ...worker, SENTRY_RELEASE: '' }).SENTRY_RELEASE).toBeUndefined();
  });

  it('reports every problem at once', () => {
    const message = failure(() => loadWebEnv({ APP_ENV: 'prod', APP_URL: 'nope' }));
    expect(message).toContain('APP_ENV');
    expect(message).toContain('DATABASE_URL: is required');
    expect(message).toContain('APP_URL');
  });

  it('never prints values', () => {
    const message = failure(() =>
      loadWorkerEnv({ ...worker, DATABASE_URL: 'mysql://app:secret-pw@localhost/db' }),
    );
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('secret-pw');
  });

  it('parses flags strictly', () => {
    expect(loadWorkerEnv({ ...worker, SRI_MOCK_MODE: 'true' }).SRI_MOCK_MODE).toBe(true);
    expect(failure(() => loadWorkerEnv({ ...worker, SRI_MOCK_MODE: '1' }))).toContain(
      'SRI_MOCK_MODE',
    );
  });

  it.each([
    ['web', () => loadWebEnv({ ...web, APP_ENV: 'production', SRI_MOCK_MODE: 'true' })],
    ['worker', () => loadWorkerEnv({ ...worker, APP_ENV: 'production', SRI_MOCK_MODE: 'true' })],
  ])('refuses SRI mock mode in production for %s', (_, load) => {
    expect(failure(load)).toContain('SRI_MOCK_MODE: must be false');
  });

  it('needs the operator RUC in production for the worker too, which issues for batches', () => {
    const production = { ...worker, APP_ENV: 'production', EMAIL_PROVIDER: 'none' };
    expect(failure(() => loadWorkerEnv(production))).toContain('OPERATOR_RUC: is required');
    expect(loadWorkerEnv({ ...production, OPERATOR_RUC: '1712345678001' }).OPERATOR_RUC).toBe(
      '1712345678001',
    );
  });

  it('takes Better Stack’s token and ingesting host together, or neither', () => {
    const host = { BETTERSTACK_INGESTING_HOST: 's123.eu-nbg-2.betterstackdata.com' };
    const token = { BETTERSTACK_SOURCE_TOKEN: 'token' };
    const migrate = { APP_ENV: 'local', MIGRATION_DATABASE_URL: 'postgresql://o:p@h/d' };
    for (const load of [
      (extra: object) => loadWebEnv({ ...web, ...extra }),
      (extra: object) => loadWorkerEnv({ ...worker, ...extra }),
      (extra: object) => loadMigrateEnv({ ...migrate, ...extra }),
    ]) {
      expect(failure(() => load(token))).toContain('BETTERSTACK_INGESTING_HOST');
      expect(failure(() => load(host))).toContain('BETTERSTACK_INGESTING_HOST');
      expect(load({ ...token, ...host })).toMatchObject({ ...token, ...host });
    }
  });

  it('allows SRI mock mode outside production', () => {
    const env = loadWebEnv({ ...web, APP_ENV: 'staging', SRI_MOCK_MODE: 'true' });
    expect(env.SRI_MOCK_MODE).toBe(true);
  });

  it('keeps the migration url separate from the app url', () => {
    expect(
      loadMigrateEnv({ APP_ENV: 'local', MIGRATION_DATABASE_URL: 'postgresql://o:p@h/d' }),
    ).toMatchObject({ MIGRATION_DATABASE_URL: 'postgresql://o:p@h/d' });
    expect(failure(() => loadMigrateEnv(worker))).toContain('MIGRATION_DATABASE_URL');
  });

  it('reads a previous certificate key only in its format (ADR-052)', () => {
    expect(
      loadWorkerEnv({ ...worker, CERT_ENCRYPTION_KEY_PREVIOUS: 'cd'.repeat(32) })
        .CERT_ENCRYPTION_KEY_PREVIOUS,
    ).toBe('cd'.repeat(32));
    expect(
      failure(() => loadWorkerEnv({ ...worker, CERT_ENCRYPTION_KEY_PREVIOUS: 'short' })),
    ).toContain('CERT_ENCRYPTION_KEY_PREVIOUS');
  });
});

describe('auth and email', () => {
  it('needs a long AUTH_SECRET for web', () => {
    expect(failure(() => loadWebEnv({ ...web, AUTH_SECRET: 'short' }))).toMatch(/AUTH_SECRET/);
  });

  // ADR-082.
  it('takes a previous AUTH_SECRET during a rotation, never the same one', () => {
    const previous = 'y'.repeat(32);
    expect(loadWebEnv({ ...web, AUTH_SECRET_PREVIOUS: previous }).AUTH_SECRET_PREVIOUS).toBe(
      previous,
    );
    expect(failure(() => loadWebEnv({ ...web, AUTH_SECRET_PREVIOUS: web.AUTH_SECRET }))).toMatch(
      /AUTH_SECRET_PREVIOUS: must differ from AUTH_SECRET/,
    );
    expect(
      failure(() =>
        loadAuthSecretRotationEnv({
          ...worker,
          AUTH_SECRET: web.AUTH_SECRET,
          AUTH_SECRET_PREVIOUS: web.AUTH_SECRET,
        }),
      ),
    ).toMatch(/must differ/);
  });

  it('lets local run without Mailgun', () => {
    expect(loadWorkerEnv(worker)).toMatchObject({ MAILGUN_REGION: 'us' });
  });

  it('requires Mailgun outside local, unless sending is off', () => {
    expect(failure(() => loadWorkerEnv({ ...worker, APP_ENV: 'staging' }))).toMatch(
      /MAILGUN_API_KEY: is required outside local/,
    );
    expect(
      emailProviderOf(loadWorkerEnv({ ...worker, APP_ENV: 'staging', EMAIL_PROVIDER: 'none' })),
    ).toBe('none');
    expect(
      failure(() =>
        loadWorkerEnv({ ...worker, EMAIL_PROVIDER: 'mailgun', MAILGUN_DOMAIN: 'mg.example.com' }),
      ),
    ).toMatch(/MAILGUN_API_KEY: is required to send through Mailgun/);
    // Links with tokens never reach a shared log.
    expect(
      failure(() => loadWorkerEnv({ ...worker, APP_ENV: 'staging', EMAIL_PROVIDER: 'log' })),
    ).toMatch(/EMAIL_PROVIDER: log is local only/);
  });

  it('chooses Mailgun when its keys are set, and the log otherwise, locally', () => {
    const keys = {
      MAILGUN_API_KEY: 'key',
      MAILGUN_DOMAIN: 'mg.example.com',
      EMAIL_FROM: 'Comprobify <no-reply@mg.example.com>',
    };
    expect(emailProviderOf(loadWorkerEnv({ ...worker, ...keys }))).toBe('mailgun');
    expect(emailProviderOf(loadWorkerEnv(worker))).toBe('log');
  });

  // From another domain Mailgun shows a sender of its own, and the mail lands in spam.
  it('wants every sender on the domain Mailgun sends for', () => {
    const load = (senders: Record<string, string>) =>
      loadWorkerEnv({
        ...worker,
        MAILGUN_API_KEY: 'key',
        MAILGUN_DOMAIN: 'mg.example.com',
        ...senders,
      });
    const good = 'Comprobify <no-reply@mg.example.com>';
    expect(load({ EMAIL_FROM: good, EMAIL_FROM_DOCUMENTS: 'docs@MG.example.com' })).toBeTruthy();
    for (const bad of ['Comprobify <no-reply@example.com>', 'no-reply@evilmg.example.com'])
      expect(failure(() => load({ EMAIL_FROM: bad }))).toMatch(
        /EMAIL_FROM: must be an address on MAILGUN_DOMAIN/,
      );
    expect(
      failure(() => load({ EMAIL_FROM: good, EMAIL_FROM_DOCUMENTS: 'docs@example.com' })),
    ).toMatch(/EMAIL_FROM_DOCUMENTS: must be/);
    // Nothing is sent, so nothing to check.
    expect(load({ EMAIL_PROVIDER: 'none', EMAIL_FROM: 'a@example.com' })).toBeTruthy();
  });

  it('refuses the test recipient in production', () => {
    const production = {
      ...worker,
      APP_ENV: 'production',
      MAILGUN_API_KEY: 'key',
      MAILGUN_DOMAIN: 'mg.example.com',
      EMAIL_FROM: 'Comprobify <no-reply@mg.example.com>',
      EMAIL_REDIRECT_TO: 'owner@example.com',
    };
    expect(failure(() => loadWorkerEnv(production))).toMatch(
      /EMAIL_REDIRECT_TO: must be unset in production/,
    );
    expect(loadWorkerEnv({ ...production, APP_ENV: 'staging' })).toMatchObject({
      EMAIL_REDIRECT_TO: 'owner@example.com',
    });
  });
});

describe('legal agreements', () => {
  it('are off by default', () => {
    expect(loadWebEnv(web)).toMatchObject({ AGREEMENTS_ENABLED: false });
  });

  it('need the operator details once on', () => {
    const message = failure(() => loadWebEnv({ ...web, AGREEMENTS_ENABLED: 'true' }));
    for (const name of ['OPERATOR_NAME', 'OPERATOR_RUC', 'OPERATOR_ADDRESS', 'SUPPORT_EMAIL']) {
      expect(message).toContain(`${name}: is required when AGREEMENTS_ENABLED is true`);
    }
  });
});

describe('the support phone', () => {
  it('is optional, and must look like a phone number', () => {
    expect(loadWebEnv(web).SUPPORT_PHONE).toBeUndefined();
    expect(loadWebEnv({ ...web, SUPPORT_PHONE: '' }).SUPPORT_PHONE).toBeUndefined();
    expect(loadWebEnv({ ...web, SUPPORT_PHONE: '+593 99 123 4567' })).toMatchObject({
      SUPPORT_PHONE: '+593 99 123 4567',
    });
    expect(failure(() => loadWebEnv({ ...web, SUPPORT_PHONE: 'call me' }))).toContain(
      'SUPPORT_PHONE',
    );
  });
});

describe('the operator RUC (Anexo 26)', () => {
  it('is required in production, so no invoice leaves out "RUC Proveedor"', () => {
    const message = failure(() => loadWebEnv({ ...web, APP_ENV: 'production' }));
    expect(message).toContain('OPERATOR_RUC: is required when APP_ENV is production');
    expect(() =>
      loadWebEnv({
        ...web,
        APP_ENV: 'production',
        OPERATOR_RUC: '1712345678001',
        SIGN_UP_OPEN: 'false',
      }),
    ).not.toThrow();
  });
});

describe('sign-up (ADR-059)', () => {
  it('is stated in production, and open elsewhere unless closed', () => {
    const production = { ...web, APP_ENV: 'production', OPERATOR_RUC: '1712345678001' };
    expect(failure(() => loadWebEnv(production))).toContain(
      'SIGN_UP_OPEN: is required when APP_ENV is production',
    );
    expect(loadWebEnv({ ...production, SIGN_UP_OPEN: 'false' }).SIGN_UP_OPEN).toBe(false);
    expect(loadWebEnv(web).SIGN_UP_OPEN).toBeUndefined();
    expect(loadWebEnv({ ...web, SIGN_UP_OPEN: 'false' }).SIGN_UP_OPEN).toBe(false);
  });
});

describe('test env', () => {
  const app = 'postgres://app:x@localhost:5432/comprobify_test';
  const owner = 'postgres://owner:x@localhost:5432/comprobify_test';

  it('accepts databases named *_test', () => {
    expect(loadTestEnv({ TEST_DATABASE_URL: app, TEST_MIGRATION_DATABASE_URL: owner })).toEqual({
      TEST_DATABASE_URL: app,
      TEST_MIGRATION_DATABASE_URL: owner,
    });
  });

  it('refuses any other database', () => {
    const load = () =>
      loadTestEnv({
        TEST_DATABASE_URL: app.replace('_test', '_local'),
        TEST_MIGRATION_DATABASE_URL: owner,
      });
    expect(load).toThrow(/TEST_DATABASE_URL: database name must end in _test/);
  });
});

describe('loadE2eEnv', () => {
  it('refuses a database that is not an E2E one', () => {
    const app = 'postgres://app:secret@localhost:5432/comprobify_local';
    expect(() => loadE2eEnv({ E2E_DATABASE_URL: app, E2E_MIGRATION_DATABASE_URL: app })).toThrow(
      /E2E_DATABASE_URL: database name must end in _e2e/,
    );
    const e2e = 'postgres://app:secret@localhost:5432/comprobify_e2e';
    expect(loadE2eEnv({ E2E_DATABASE_URL: e2e, E2E_MIGRATION_DATABASE_URL: e2e })).toEqual({
      E2E_DATABASE_URL: e2e,
      E2E_MIGRATION_DATABASE_URL: e2e,
    });
  });
});

describe('.env.example', () => {
  const example = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
  const documented = new Set(
    [...example.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]),
  );

  it('documents every schema variable', () => {
    const keys = [
      webEnvSchema,
      workerEnvSchema,
      migrateEnvSchema,
      testEnvSchema,
      e2eEnvSchema,
    ].flatMap((schema) => Object.keys(schema.shape));
    expect(keys.filter((key) => !documented.has(key))).toEqual([]);
  });
});

// ADR-014: only the owner sends to SRI, from the gate checklist. Everything automated
// answers from the mock.
describe('the SRI mock and email in automated runs', () => {
  const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

  it('is on in CI, in the local stack and in the example env', () => {
    expect(read('.github/workflows/ci.yml')).toMatch(/^ {2}SRI_MOCK_MODE: 'true'$/m);
    const stack = read('infra/compose.yaml');
    expect(stack.match(/SRI_MOCK_MODE: 'true'/g)).toHaveLength(2);
    // Nor does the stack's worker email anyone (ADR-015).
    expect(stack).toMatch(/^ {6}EMAIL_PROVIDER: log$/m);
    expect(read('.env.example')).toMatch(/^SRI_MOCK_MODE=true$/m);
    expect(read('.github/workflows/ci.yml')).not.toMatch(/SRI_(TEST|PRODUCTION)_URL/);
  });
});

// ADR-054: each process's share of the cluster's connections.
describe('the connection budget', () => {
  it('defaults to 8 for the web and 9 for the worker', () => {
    expect(loadWebEnv(web).WEB_DATABASE_CONNECTIONS).toBe(8);
    expect(loadWorkerEnv(worker).WORKER_DATABASE_CONNECTIONS).toBe(9);
  });

  it("refuses less than pg-boss's part leaves room for", () => {
    expect(() => loadWebEnv({ ...web, WEB_DATABASE_CONNECTIONS: '2' })).toThrow(
      /WEB_DATABASE_CONNECTIONS/,
    );
    expect(() => loadWorkerEnv({ ...worker, WORKER_DATABASE_CONNECTIONS: '3' })).toThrow(
      /WORKER_DATABASE_CONNECTIONS/,
    );
  });
});

// ADR-053: the load test runs on staging's mock SRI, never production or SRI itself.
describe('loadPerfEnv', () => {
  const perf = { ...web, SRI_MOCK_MODE: 'true' };

  it('loads with the mock, the web on the stack network by default', () => {
    expect(loadPerfEnv(perf).PERF_WEB_URL).toBe('http://web:3000');
  });

  it('refuses a real SRI, and production', () => {
    expect(() => loadPerfEnv({ ...perf, SRI_MOCK_MODE: 'false' })).toThrow(
      /SRI_MOCK_MODE: must be true/,
    );
    expect(() => loadPerfEnv({ ...perf, APP_ENV: 'production' })).toThrow(
      /APP_ENV: must not be production/,
    );
  });
});

// ADR-086: made-up data, and a public password, never reach a real deployment.
describe('loadSeedEnv', () => {
  const seed = {
    ...web,
    MIGRATION_DATABASE_URL: worker.DATABASE_URL,
    APP_URL: 'http://localhost:3000',
    SRI_MOCK_MODE: 'true',
  };

  it('refuses production, a real SRI, and the default password outside local', () => {
    expect(loadSeedEnv(seed).SEED_PASSWORD).toBe('comprobify-demo');
    expect(failure(() => loadSeedEnv({ ...seed, APP_ENV: 'production' }))).toMatch(/APP_ENV/);
    expect(failure(() => loadSeedEnv({ ...seed, SRI_MOCK_MODE: 'false' }))).toMatch(
      /SRI_MOCK_MODE: must be true/,
    );
    expect(failure(() => loadSeedEnv({ ...seed, APP_ENV: 'staging' }))).toMatch(
      /SEED_PASSWORD: is required outside local/,
    );
  });

  it('takes the operator’s own company whole, or not at all', () => {
    const own = { SEED_COMPANY_RUC: '1712345678001', SEED_COMPANY_NAME: 'Mi Empresa' };
    expect(loadSeedEnv({ ...seed, ...own })).toMatchObject(own);
    expect(failure(() => loadSeedEnv({ ...seed, SEED_COMPANY_RUC: own.SEED_COMPANY_RUC }))).toMatch(
      /set together/,
    );
    expect(failure(() => loadSeedEnv({ ...seed, ...own, SEED_COMPANY_P12: 'firma.p12' }))).toMatch(
      /SEED_COMPANY_P12: needs/,
    );
  });
});
