import { neon } from '@neondatabase/serverless';
import { drizzle as drizzleNeonHttp, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { drizzle as drizzleNodePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import * as schema from './schema';

// Plain string map so tests can inject an env without touching real
// process state or any live database.
export type EnvSource = Record<string, string | undefined>;

export interface ServerEnv {
  databaseUrl: string;
  baseURL: string;
  betterAuthSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  adminEmail?: string;
}

// Both driver branches are parametrized with the real schema so
// service signatures typed against `Db` keep full table typing on
// either runtime (Neon HTTP in production, node-postgres locally).
export type Db = NeonHttpDatabase<typeof schema> | NodePgDatabase<typeof schema>;

export type DbDriverKind = 'neon-http' | 'node-postgres';

const DEFAULT_BASE_URL = 'http://localhost:3000';

// Workers bindings live on the `cloudflare:workers` module, which does
// not exist under Bun/Node test runs. The failed dynamic import falls
// through to `process.env` (populated from bindings on Workers when
// nodejs_compat_populate_process_env is active) instead of crashing
// local execution.
let cloudflareEnv: EnvSource | undefined;
try {
  const cloudflareWorkersModule: string = 'cloudflare:workers';
  cloudflareEnv = (await import(/* @vite-ignore */ cloudflareWorkersModule)).env as EnvSource;
} catch {
  cloudflareEnv = undefined;
}

const getProcessEnv = (): EnvSource => {
  // `process` is absent in some edge runtimes; treat that as empty env
  // so the DATABASE_URL check below produces the actionable error.
  const proc = (globalThis as { process?: { env?: EnvSource } }).process;
  return proc?.env ?? {};
};

const definedEntries = (source: EnvSource | undefined): EnvSource => {
  if (!source) {
    return {};
  }
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined));
};

// Single runtime-env accessor for all server code: injected env (tests)
// wins, then Workers bindings, then process.env (local Bun/scripts).
// Only DATABASE_URL is hard-required here because DB tasks run before
// Google credentials exist (deferred OAuth); auth construction in
// Task 4 validates the Google pair and the Better Auth secret.
export const getServerEnv = (injected?: EnvSource): ServerEnv => {
  const source: EnvSource = injected ?? { ...getProcessEnv(), ...definedEntries(cloudflareEnv) };

  const databaseUrl = source.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not set. Set it in web/.dev.vars (Workers dev), web/.env (local scripts), or the Worker secrets before calling getDb().'
    );
  }

  const adminEmail = source.ADMIN_EMAIL?.trim();

  return {
    databaseUrl,
    baseURL: source.BETTER_AUTH_URL?.trim() || DEFAULT_BASE_URL,
    betterAuthSecret: source.BETTER_AUTH_SECRET?.trim() ?? '',
    googleClientId: source.GOOGLE_CLIENT_ID?.trim() ?? '',
    googleClientSecret: source.GOOGLE_CLIENT_SECRET?.trim() ?? '',
    ...(adminEmail ? { adminEmail } : {})
  };
};

export const getDatabaseUrl = (injected?: EnvSource): string => getServerEnv(injected).databaseUrl;

// Driver choice is isolated here so service code stays driver-agnostic:
// Neon hosts speak HTTP (no TCP sockets on Workers); every other host
// (local compose Postgres) uses node-postgres over TCP.
export const selectDbDriver = (databaseUrl: string): DbDriverKind => {
  let hostname: string;
  try {
    hostname = new URL(databaseUrl).hostname;
  } catch {
    // Never echo the URL itself: it may embed credentials.
    throw new Error('DATABASE_URL is not a valid URL.');
  }
  // Exact host or a true subdomain only: a substring check would also
  // match lookalike hosts (neon.tech.evil.com, notneon.tech) and route
  // them over HTTP to a non-Neon endpoint.
  return hostname === 'neon.tech' || hostname.endsWith('.neon.tech')
    ? 'neon-http'
    : 'node-postgres';
};

let cachedDb: Db | undefined;
let cachedDatabaseUrl: string | undefined;
let cachedPool: Pool | undefined;

type PoolFactory = (connectionString: string) => Pool;

// The only DB construction point in server code. Cached per URL so
// repeated calls in one isolate reuse a single client/pool, while a
// changed URL (tests injecting env) builds a fresh instance and ends
// the replaced pool so idle clients are not leaked across switches.
export const getDb = (
  injected?: EnvSource,
  createPool: PoolFactory = (connectionString) => new Pool({ connectionString })
): Db => {
  const databaseUrl = getDatabaseUrl(injected);

  if (cachedDb && cachedDatabaseUrl === databaseUrl) {
    return cachedDb;
  }

  const previousPool = cachedPool;
  cachedPool = undefined;

  let db: Db;
  if (selectDbDriver(databaseUrl) === 'neon-http') {
    db = drizzleNeonHttp(neon(databaseUrl), { schema });
  } else {
    const pool = createPool(databaseUrl);
    cachedPool = pool;
    db = drizzleNodePg(pool, { schema });
  }

  if (previousPool) {
    // Fire-and-forget drain: the previous pool is already replaced, so
    // a close failure must not fail the caller that just got a live Db.
    void previousPool.end().catch(() => undefined);
  }

  cachedDb = db;
  cachedDatabaseUrl = databaseUrl;
  return db;
};
