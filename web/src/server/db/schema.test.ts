import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { allocateRevisions } from '../sync/revisions.server';
import * as schema from './schema';

const domainTables = [
  schema.wallets,
  schema.categories,
  schema.transactions,
  schema.budgets,
  schema.tombstones
];

describe('server schema shape', () => {
  it('domain tables expose userId + serverRevision columns', () => {
    for (const t of domainTables) {
      expect(t.userId).toBeDefined();
      expect(t.serverRevision).toBeDefined();
    }
  });

  it('syncCounters exposes userId + revision columns', () => {
    expect(schema.syncCounters.userId).toBeDefined();
    expect(schema.syncCounters.revision).toBeDefined();
  });

  it('invites exposes the allowlist columns', () => {
    expect(schema.invites.email).toBeDefined();
    expect(schema.invites.createdBy).toBeDefined();
    expect(schema.invites.redeemedByUserId).toBeDefined();
    expect(schema.invites.redeemedAt).toBeDefined();
    expect(schema.invites.createdAt).toBeDefined();
  });

  it('auth tables expose the Better Auth adapter columns', () => {
    for (const column of [
      'id',
      'name',
      'email',
      'emailVerified',
      'image',
      'createdAt',
      'updatedAt'
    ] as const) {
      expect(schema.authUser[column]).toBeDefined();
    }
    for (const column of [
      'id',
      'expiresAt',
      'token',
      'ipAddress',
      'userAgent',
      'userId'
    ] as const) {
      expect(schema.authSession[column]).toBeDefined();
    }
    for (const column of [
      'id',
      'accountId',
      'providerId',
      'userId',
      'accessToken',
      'refreshToken',
      'password'
    ] as const) {
      expect(schema.authAccount[column]).toBeDefined();
    }
    for (const column of ['id', 'identifier', 'value', 'expiresAt'] as const) {
      expect(schema.authVerification[column]).toBeDefined();
    }
  });

  it('transactions expose the mobile fields plus transactionDate', () => {
    for (const column of [
      'walletId',
      'categoryId',
      'amount',
      'type',
      'targetWalletId',
      'notes',
      'transactionDate',
      'syncedAt'
    ] as const) {
      expect(schema.transactions[column]).toBeDefined();
    }
  });
});

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `schema-test-a-${userSuffix}`;
const userB = `schema-test-b-${userSuffix}`;

// Integration runs only against a migrated local Postgres; the unit
// shape assertions above stay the gate for plain `bun run test` runs.
describe.skipIf(!testDatabaseUrl)('server schema integration (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  beforeAll(() => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
  });

  afterAll(async () => {
    await pool.query('delete from sync_counters where user_id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('migrated domain tables carry user_id + server_revision and the revision indexes', async () => {
    const columns = await pool.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public'
         and table_name in ('wallets', 'categories', 'transactions', 'budgets', 'tombstones')
         and column_name in ('user_id', 'server_revision')`
    );
    const found = new Set(columns.rows.map((row) => `${row.table_name}.${row.column_name}`));
    for (const table of ['wallets', 'categories', 'transactions', 'budgets', 'tombstones']) {
      expect(found.has(`${table}.user_id`)).toBe(true);
      expect(found.has(`${table}.server_revision`)).toBe(true);
    }

    const indexes = await pool.query<{ indexname: string }>(
      `select indexname from pg_indexes where schemaname = 'public'`
    );
    const indexNames = new Set(indexes.rows.map((row) => row.indexname));
    for (const table of ['wallets', 'categories', 'transactions', 'budgets', 'tombstones']) {
      expect(indexNames.has(`${table}_user_id_server_revision_idx`)).toBe(true);
    }
    expect(indexNames.has('transactions_user_id_transaction_date_idx')).toBe(true);
  });

  it('interleaved allocations stay strictly increasing per user and independent across users', async () => {
    expect(await allocateRevisions(db, userA, 0)).toEqual([]);

    const aFirst = await allocateRevisions(db, userA, 3);
    const bFirst = await allocateRevisions(db, userB, 2);
    const aSecond = await allocateRevisions(db, userA, 2);
    const bSecond = await allocateRevisions(db, userB, 3);

    // Fresh counters start at 1, so each user's range is exact...
    expect(aFirst).toEqual([1, 2, 3]);
    expect(bFirst).toEqual([1, 2]);
    expect(aSecond).toEqual([4, 5]);
    expect(bSecond).toEqual([3, 4, 5]);

    // ...and every sequence is strictly increasing on its own terms.
    for (const sequence of [aFirst, aSecond, bFirst, bSecond]) {
      for (let i = 1; i < sequence.length; i += 1) {
        expect(sequence[i]).toBeGreaterThan(sequence[i - 1]);
      }
    }
    expect(Math.max(...aFirst)).toBeLessThan(Math.min(...aSecond));
    expect(Math.max(...bFirst)).toBeLessThan(Math.min(...bSecond));
  });

  it('concurrent allocations for one user never overlap', async () => {
    const blocks = await Promise.all(
      Array.from({ length: 5 }, () => allocateRevisions(db, userA, 2))
    );
    const flat = blocks.flat().sort((a, b) => a - b);
    expect(new Set(flat).size).toBe(flat.length);
    for (let i = 1; i < flat.length; i += 1) {
      expect(flat[i]).toBe(flat[i - 1] + 1);
    }
  });

  it('rejects negative and fractional counts', async () => {
    await expect(allocateRevisions(db, userA, -1)).rejects.toThrow(/count/);
    await expect(allocateRevisions(db, userA, 1.5)).rejects.toThrow(/count/);
  });
});
