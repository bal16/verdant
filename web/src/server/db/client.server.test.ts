import { describe, expect, it } from 'vitest';

import { getDb, getServerEnv, selectDbDriver } from './client.server';

const neonEnv = {
  DATABASE_URL: 'postgres://user:pass@ep-example.aws.neon.tech/neondb?sslmode=require',
  BETTER_AUTH_URL: 'https://spendsense-web.example.workers.dev',
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  ADMIN_EMAIL: 'admin@example.com'
};

const localEnv = {
  DATABASE_URL: 'postgres://spendsense:spendsense@localhost:5432/spendsense_dev'
};

describe('getServerEnv', () => {
  it('maps injected env names to ServerEnv fields', () => {
    expect(getServerEnv(neonEnv)).toEqual({
      databaseUrl: neonEnv.DATABASE_URL,
      baseURL: neonEnv.BETTER_AUTH_URL,
      googleClientId: 'google-id',
      googleClientSecret: 'google-secret',
      adminEmail: 'admin@example.com'
    });
  });

  it('defaults baseURL to localhost and omits adminEmail when unset', () => {
    const env = getServerEnv(localEnv);
    expect(env.baseURL).toBe('http://localhost:3000');
    expect(env.googleClientId).toBe('');
    expect(env.googleClientSecret).toBe('');
    expect(env.adminEmail).toBeUndefined();
  });

  it('throws naming DATABASE_URL when it is missing or blank', () => {
    expect(() => getServerEnv({})).toThrow(/DATABASE_URL is not set/);
    expect(() => getServerEnv({ DATABASE_URL: '   ' })).toThrow(/DATABASE_URL is not set/);
  });
});

describe('selectDbDriver', () => {
  it('selects neon-http for neon.tech hosts', () => {
    expect(selectDbDriver(neonEnv.DATABASE_URL)).toBe('neon-http');
  });

  it('selects node-postgres for local compose hosts', () => {
    expect(selectDbDriver(localEnv.DATABASE_URL)).toBe('node-postgres');
    expect(selectDbDriver('postgres://spendsense:spendsense@postgres:5432/spendsense_dev')).toBe(
      'node-postgres'
    );
  });

  it('rejects malformed URLs without echoing the value', () => {
    expect(() => selectDbDriver('not a url')).toThrow(/DATABASE_URL is not a valid URL/);
  });
});

describe('getDb', () => {
  it('constructs a client per injected URL without connecting', () => {
    const neonDb = getDb(neonEnv);
    const localDb = getDb(localEnv);
    expect(neonDb).toBeDefined();
    expect(localDb).toBeDefined();
    expect(neonDb).not.toBe(localDb);
  });

  it('caches the instance for the same URL', () => {
    expect(getDb(localEnv)).toBe(getDb(localEnv));
  });
});
