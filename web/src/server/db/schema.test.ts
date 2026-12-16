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

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
    // sync_counters.user_id now FK-references the user table, so the
    // allocator tests run against real minimal auth rows.
    await db.insert(schema.authUser).values([
      { id: userA, name: 'Schema Test A', email: `${userA}@example.invalid` },
      { id: userB, name: 'Schema Test B', email: `${userB}@example.invalid` }
    ]);
  });

  afterAll(async () => {
    // Deleting the users cascades to counters and every domain row
    // these tests inserted.
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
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

    const indexes = await pool.query<{ tablename: string; indexname: string; indexdef: string }>(
      `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public'`
    );
    const byName = new Map(indexes.rows.map((row) => [row.indexname, row]));
    // Pin composition AND column order from the rendered indexdef,
    // not just the index name.
    for (const table of ['wallets', 'categories', 'transactions', 'budgets', 'tombstones']) {
      const row = byName.get(`${table}_user_id_server_revision_idx`);
      expect(row?.tablename).toBe(table);
      expect(row?.indexdef).toContain('(user_id, server_revision)');
    }
    expect(byName.get('transactions_user_id_transaction_date_idx')?.indexdef).toContain(
      '(user_id, transaction_date)'
    );
    expect(byName.get('invites_email_lower_unique')?.indexdef).toContain('lower(email)');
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
    // Unique values spanning exactly length-1 are contiguous with no
    // gaps or overlaps (toSorted is unavailable under the ES2022 lib).
    const flat = blocks.flat();
    expect(new Set(flat).size).toBe(flat.length);
    expect(Math.max(...flat) - Math.min(...flat)).toBe(flat.length - 1);
  });

  it('same wallet id coexists under two users, but a cross-user wallet reference is rejected', async () => {
    const sharedWalletId = `shared-wallet-${userSuffix}`;
    await db.insert(schema.wallets).values([
      { id: sharedWalletId, userId: userA, name: 'A wallet' },
      { id: sharedWalletId, userId: userB, name: 'B wallet' }
    ]);

    const owned = await pool.query<{ n: string }>(
      'select count(*) as n from wallets where id = $1',
      [sharedWalletId]
    );
    expect(Number(owned.rows[0].n)).toBe(2);

    // Positive control: B's own transaction against B's wallet works.
    await db.insert(schema.transactions).values({
      id: `own-tx-${userSuffix}`,
      userId: userB,
      walletId: sharedWalletId,
      amount: 1000,
      type: 'expense'
    });

    // The composite FK pins (userId, walletId): user B cannot point at
    // a wallet that exists only under user A, even though the bare id
    // exists in the table.
    const aOnlyWalletId = `a-only-wallet-${userSuffix}`;
    await db
      .insert(schema.wallets)
      .values({ id: aOnlyWalletId, userId: userA, name: 'A only wallet' });
    let caught: unknown;
    try {
      await db.insert(schema.transactions).values({
        id: `cross-tx-${userSuffix}`,
        userId: userB,
        walletId: aOnlyWalletId,
        amount: 1000,
        type: 'expense'
      });
    } catch (error) {
      caught = error;
    }
    // Drizzle wraps the pg error, so assert on the cause chain: the
    // rejection must name the composite wallet FK constraint.
    expect(caught).toBeInstanceOf(Error);
    const causeText = String((caught as { cause?: unknown }).cause ?? caught);
    expect(causeText).toContain('violates foreign key constraint');
    expect(causeText).toContain('transactions_user_id_wallet_id_fk');
  });

  it('rejects negative and fractional counts', async () => {
    await expect(allocateRevisions(db, userA, -1)).rejects.toThrow(/count/);
    await expect(allocateRevisions(db, userA, 1.5)).rejects.toThrow(/count/);
  });
});
