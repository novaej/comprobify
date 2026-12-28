import type { Logger } from '@comprobify/config/logger';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { z } from 'zod';
import { assertSafeConnection } from './boot-guard';
import * as schema from './schema';

export type TenantContext = { tenantId: string };

export type Tx = {
  db: NodePgDatabase<typeof schema>;
  // Same connection as db. Also the pg-boss IDatabase shape (ADR-003).
  executeSql: <Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ) => Promise<{ rows: Row[] }>;
};

export type IdentityDb = NodePgDatabase<typeof schema>;

export type Database = {
  withTenant: <T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>) => Promise<T>;
  withSystem: <T>(reason: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;
  // Identity lookups only: the user's own memberships and organizations (ADR-010).
  withUser: <T>(userId: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;
  // The one exception to NFR-SEC-2 (ADR-009): Better Auth and the rate limiter use
  // it for the global identity tables only. It sets no context, so a tenant table
  // reached through it raises.
  identity: IdentityDb;
  // ADR-068: the one read made before a company is known. An API request carries only its key; this
  // gives the active key's id and company for its hash, or null, through app_resolve_api_key.
  findApiKey: (hash: string) => Promise<{ keyId: string; tenantId: string } | null>;
  assertSafeConnection: () => Promise<void>;
  // Touches no tables, so it needs no context. For health checks.
  ping: () => Promise<void>;
  close: () => Promise<void>;
};

export type DatabaseOptions = {
  connectionString: string;
  logger: Logger;
  maxConnections?: number;
  // Who connects: the app (the default) or the owner, for migrations and operator scripts.
  role?: 'app' | 'owner';
};

// ADR-056: the app reaches system context by switching to this role for one transaction. The
// owner needs no switch: the system policy names it too.
export const SYSTEM_ROLE = 'comprobify_system';

// A full pool makes a request wait for a connection; past this it fails rather than hang (ADR-054).
const CONNECT_TIMEOUT_MS = 10_000;

const uuid = z.uuid();
const sha256Hex = /^[0-9a-f]{64}$/;

type KeyRow = { key_id: string; key_tenant_id: string };
const keyFrom = (rows: KeyRow[]) =>
  rows[0] ? { keyId: rows[0].key_id, tenantId: rows[0].key_tenant_id } : null;

// One Drizzle instance per pooled connection, kept as long as the connection: building one walks
// the whole schema, which was a tenth of the web's CPU when done for every transaction.
const instances = new WeakMap<PoolClient, NodePgDatabase<typeof schema>>();
function drizzleFor(client: PoolClient): NodePgDatabase<typeof schema> {
  let db = instances.get(client);
  if (!db) {
    db = drizzle({ client, schema });
    instances.set(client, db);
  }
  return db;
}

async function inTransaction<T>(
  pool: Pool,
  setContext: (client: PoolClient) => Promise<unknown>,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    await setContext(client);
    const result = await fn({
      db: drizzleFor(client),
      // eslint-disable-next-line no-restricted-syntax -- the wrapper itself; its callers are checked
      executeSql: (text, values) => client.query(text, values),
    });
    await client.query('COMMIT');
    return result;
  } catch (error) {
    // A client that can't roll back must not return to the pool.
    await client.query('ROLLBACK').catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}

// NFR-SEC-2: the only ways to reach the database.
export function createDatabase(options: DatabaseOptions): Database {
  const { connectionString, logger, maxConnections, role = 'app' } = options;
  const pool = new Pool({
    connectionString,
    max: maxConnections,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });
  pool.on('error', (err) =>
    logger.error('Idle database client failed', { event: 'db.pool_error', err }),
  );

  return {
    async withTenant(ctx, fn) {
      if (!uuid.safeParse(ctx.tenantId).success) throw new Error('Invalid tenant id');
      return inTransaction(
        pool,
        (client) => client.query(`SELECT set_config('app.tenant_id', $1, true)`, [ctx.tenantId]),
        fn,
      );
    },

    async withUser(userId, fn) {
      if (!uuid.safeParse(userId).success) throw new Error('Invalid user id');
      return inTransaction(
        pool,
        (client) => client.query(`SELECT set_config('app.user_id', $1, true)`, [userId]),
        fn,
      );
    },

    async withSystem(reason, fn) {
      if (!reason.trim()) throw new Error('System context needs a reason');
      // Routine on most pages, so only while investigating (ADR-060); the super admin's
      // cross-company work is in the platform activity log.
      logger.debug('System context', { event: 'db.system_context', reason });
      return inTransaction(
        pool,
        (client) =>
          client.query(
            `SELECT set_config('app.rls_system', 'on', true), set_config('role', $1, true)`,
            [role === 'app' ? SYSTEM_ROLE : 'none'],
          ),
        fn,
      );
    },

    identity: drizzle({ client: pool, schema }),
    async findApiKey(hash) {
      if (!sha256Hex.test(hash)) return null;
      const { rows } = await pool.query<KeyRow>(
        'SELECT key_id, key_tenant_id FROM app_resolve_api_key($1)',
        [hash],
      );
      return keyFrom(rows);
    },
    assertSafeConnection: () => assertSafeConnection(pool),
    ping: async () => {
      await pool.query('SELECT 1');
    },
    close: () => pool.end(),
  };
}

type Settings = { tenant: string; user: string; system: string };
const NO_CONTEXT: Settings = { tenant: '', user: '', system: '' };
// The role each context runs as: system context switches, the rest are the app's own.
const roleFor = (settings: Settings) => (settings.system === 'on' ? SYSTEM_ROLE : 'none');

// ADR-049: a whole run in one transaction, for one-off operator work such as `catalog:apply`.
// Every context call is a savepoint inside it with that call's settings only, so core workflows
// compose unchanged; nothing is kept unless `commit` is true, which makes a dry run the default.
export async function inOneTransaction<T>(
  options: DatabaseOptions & { commit: boolean },
  fn: (db: Database) => Promise<T>,
): Promise<T> {
  const pool = new Pool({ connectionString: options.connectionString, max: 1 });
  const client = await pool.connect();
  let current = NO_CONTEXT;
  let savepoints = 0;
  const apply = (settings: Settings) =>
    client.query(
      `SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true),
        set_config('app.rls_system', $3, true), set_config('role', $4, true)`,
      [settings.tenant, settings.user, settings.system, roleFor(settings)],
    );
  const handle: Tx = {
    db: drizzle({ client, schema }),
    // eslint-disable-next-line no-restricted-syntax -- the wrapper itself; its callers are checked
    executeSql: (text, values) => client.query(text, values),
  };
  const scoped = async <R>(settings: Settings, run: (tx: Tx) => Promise<R>): Promise<R> => {
    // Postgres takes no parameter for a savepoint's name, so it's built here, from a counter
    // only, so the lint rule against SQL built from values is off for these three lines (ADR-004).
    const name = `ctx_${++savepoints}`;
    const outer = current;
    // eslint-disable-next-line no-restricted-syntax -- a counter, not a value
    await client.query(`SAVEPOINT ${name}`);
    current = settings;
    await apply(settings);
    try {
      const result = await run(handle);
      // eslint-disable-next-line no-restricted-syntax -- a counter, not a value
      await client.query(`RELEASE SAVEPOINT ${name}`);
      return result;
    } catch (error) {
      // eslint-disable-next-line no-restricted-syntax -- a counter, not a value
      await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
      throw error;
    } finally {
      // A released savepoint keeps its settings; the caller's come back.
      current = outer;
      await apply(outer);
    }
  };
  const db: Database = {
    withTenant: (ctx, run) => {
      if (!uuid.safeParse(ctx.tenantId).success) throw new Error('Invalid tenant id');
      return scoped({ ...NO_CONTEXT, tenant: ctx.tenantId }, run);
    },
    withUser: (userId, run) => {
      if (!uuid.safeParse(userId).success) throw new Error('Invalid user id');
      return scoped({ ...NO_CONTEXT, user: userId }, run);
    },
    withSystem: (reason, run) => {
      if (!reason.trim()) throw new Error('System context needs a reason');
      options.logger.debug('System context', { event: 'db.system_context', reason });
      return scoped({ ...NO_CONTEXT, system: 'on' }, run);
    },
    identity: handle.db,
    findApiKey: async (hash) => {
      if (!sha256Hex.test(hash)) return null;
      const { rows } = await client.query<KeyRow>(
        'SELECT key_id, key_tenant_id FROM app_resolve_api_key($1)',
        [hash],
      );
      return keyFrom(rows);
    },
    assertSafeConnection: () => assertSafeConnection(client),
    ping: async () => {
      await client.query('SELECT 1');
    },
    // The run's own end closes it.
    close: () => Promise.resolve(),
  };
  try {
    await client.query('BEGIN');
    const result = await fn(db);
    if (options.commit) await client.query('COMMIT');
    else await client.query('ROLLBACK');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}
