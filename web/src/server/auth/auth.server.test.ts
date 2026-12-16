import { APIError } from 'better-auth/api';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import {
  assertInvitedForSignup,
  createAuth,
  EMAIL_NOT_INVITED_CODE,
  emailNotInvitedError,
  getAuth,
  normalizeAuthConfig,
  type AuthConfig
} from './auth.server';
import { createInvite } from './invites.server';

const dummyConfig: AuthConfig = {
  databaseUrl: 'postgres://spendsense:spendsense@localhost:5432/spendsense_dev',
  baseURL: 'http://localhost:3000',
  betterAuthSecret: 'test-secret-at-least-32-chars-long!!',
  googleClientId: 'dummy-google-client-id',
  googleClientSecret: 'dummy-google-client-secret',
  adminEmail: 'admin@example.invalid'
};

describe('createAuth config validation (no DB touched)', () => {
  it('throws naming the Google pair when it is missing', () => {
    expect(() => createAuth({ ...dummyConfig, googleClientId: '' })).toThrow(/GOOGLE_CLIENT_ID/);
    expect(() => createAuth({ ...dummyConfig, googleClientSecret: '' })).toThrow(
      /GOOGLE_CLIENT_ID/
    );
  });

  it('throws naming BETTER_AUTH_SECRET when the secret is missing', () => {
    expect(() => createAuth({ ...dummyConfig, betterAuthSecret: '' })).toThrow(
      /BETTER_AUTH_SECRET/
    );
  });
});

// I-1: Better Auth's OAuth callback only error-redirects (to
// callbackURL?error=<code>) when the thrown APIError body carries a
// code; without it the browser lands on a raw 403 JSON body.
describe('emailNotInvitedError (I-1)', () => {
  it('carries body.code EMAIL_NOT_INVITED and statusCode 403', () => {
    const error = emailNotInvitedError();
    expect(error).toBeInstanceOf(APIError);
    expect(error.statusCode).toBe(403);
    expect(error.body?.code).toBe('EMAIL_NOT_INVITED');
    expect(error.body?.message).toBe('This email is not invited yet.');
    expect(EMAIL_NOT_INVITED_CODE).toBe('EMAIL_NOT_INVITED');
  });
});

describe('normalizeAuthConfig (M4)', () => {
  it('trims every field and drops a blank adminEmail', () => {
    expect(
      normalizeAuthConfig({
        databaseUrl: ` ${dummyConfig.databaseUrl} `,
        baseURL: ` ${dummyConfig.baseURL} `,
        betterAuthSecret: ` ${dummyConfig.betterAuthSecret} `,
        googleClientId: ` ${dummyConfig.googleClientId} `,
        googleClientSecret: ` ${dummyConfig.googleClientSecret} `,
        adminEmail: '  '
      })
    ).toEqual({
      databaseUrl: dummyConfig.databaseUrl,
      baseURL: dummyConfig.baseURL,
      betterAuthSecret: dummyConfig.betterAuthSecret,
      googleClientId: dummyConfig.googleClientId,
      googleClientSecret: dummyConfig.googleClientSecret
    });
  });
});

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

// Construction-only proof with dummy local credentials: the instance
// builds against a real (migrated) local Postgres and answers an
// unauthenticated get-session with null. The OAuth round-trip itself
// is not exercised here (deferred checkpoint, TEMPLATE.md §Auth).
describe.skipIf(!testDatabaseUrl)('createAuth with dummy credentials (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('constructs without crashing and returns no session without a cookie', async () => {
    if (!testDatabaseUrl) {
      throw new Error('TEST_DATABASE_URL is required for this test');
    }
    const auth = createAuth({ ...dummyConfig, databaseUrl: testDatabaseUrl }, db);
    const session = await auth.api.getSession({ headers: new Headers() });
    expect(session).toBeNull();
  });

  it('assertInvitedForSignup rejects a non-invited email with EMAIL_NOT_INVITED (403)', async () => {
    const email = `assert-invite-${process.pid}-${Date.now()}@example.invalid`;
    let caught: unknown;
    try {
      await assertInvitedForSignup(db, email);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(APIError);
    expect((caught as APIError).statusCode).toBe(403);
    expect((caught as APIError).body?.code).toBe('EMAIL_NOT_INVITED');
  });

  it('assertInvitedForSignup resolves for a redeemable invite (case-insensitive)', async () => {
    const email = `assert-invite-ok-${process.pid}-${Date.now()}@example.invalid`;
    await createInvite(db, { email, createdBy: 'test' });
    try {
      await expect(assertInvitedForSignup(db, email.toUpperCase())).resolves.toBeUndefined();
    } finally {
      await pool.query('delete from invites where email = $1', [email]);
    }
  });

  it('getAuth caches per normalized config and rebuilds on config change (M3)', async () => {
    if (!testDatabaseUrl) {
      throw new Error('TEST_DATABASE_URL is required for this test');
    }
    const configA: AuthConfig = { ...dummyConfig, databaseUrl: testDatabaseUrl };
    const first = getAuth(configA);
    expect(getAuth(configA)).toBe(first);
    // Whitespace variants normalize to the same cache entry (M4).
    expect(getAuth({ ...configA, baseURL: ` ${configA.baseURL} ` })).toBe(first);

    const rebuilt = getAuth({ ...configA, googleClientId: 'other-google-client-id' });
    expect(rebuilt).not.toBe(first);
    expect(getAuth({ ...configA, googleClientId: 'other-google-client-id' })).toBe(rebuilt);
  });
});
