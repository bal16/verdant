import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { createAuth, type AuthConfig } from './auth.server';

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
});
