import { eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '@/server/db/schema';
import { syncPayloadSchema } from '@/server/sync/sync-contract';
import {
  UNKNOWN_DEVICE_LABEL,
  deleteMyAccountCore,
  deviceLabelForUserAgent,
  exportMyDataCore,
  listMySessionsCore,
  revokeMySessionCore,
  updateMyProfileCore
} from './account.functions';

// WHY the destructive cores are only ever exercised here: this suite is
// gated on TEST_DATABASE_URL, which the runner always points at the
// throwaway spendsense_test database. The dev database (owner account)
// is never the target, and every seeded identity is unique per run.
const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;

const freshUserId = (label: string) => `acct-test-${label}-${userSuffix}`;

const CHROME_WINDOWS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const SAFARI_IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const FIREFOX_LINUX_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';

describe('deviceLabelForUserAgent', () => {
  it('labels Chrome on Windows', () => {
    expect(deviceLabelForUserAgent(CHROME_WINDOWS_UA)).toBe('Chrome on Windows');
  });

  it('labels Safari on iPhone (iOS token wins over the Mac OS X substring)', () => {
    expect(deviceLabelForUserAgent(SAFARI_IPHONE_UA)).toBe('Safari on iPhone');
  });

  it('labels Firefox on Linux', () => {
    expect(deviceLabelForUserAgent(FIREFOX_LINUX_UA)).toBe('Firefox on Linux');
  });

  it('labels Chrome on Android (Android wins over the Linux substring)', () => {
    expect(
      deviceLabelForUserAgent(
        'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
      )
    ).toBe('Chrome on Android');
  });

  it('falls back for an unrecognized agent, an empty agent, and a missing agent', () => {
    expect(deviceLabelForUserAgent('SomeBot/1.0')).toBe(UNKNOWN_DEVICE_LABEL);
    expect(deviceLabelForUserAgent('')).toBe(UNKNOWN_DEVICE_LABEL);
    expect(deviceLabelForUserAgent(null)).toBe(UNKNOWN_DEVICE_LABEL);
    expect(deviceLabelForUserAgent(undefined)).toBe(UNKNOWN_DEVICE_LABEL);
  });
});

describe.skipIf(!testDatabaseUrl)('account cores (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const seedUser = async (userId: string, name = `Account Test ${userId}`) => {
    await db.insert(schema.authUser).values({
      id: userId,
      name,
      email: `${userId}@example.invalid`
    });
  };

  const seedSession = async (
    userId: string,
    id: string,
    overrides: Partial<typeof schema.authSession.$inferInsert> = {}
  ) => {
    await db.insert(schema.authSession).values({
      id,
      userId,
      token: `token-${id}`,
      expiresAt: new Date('2026-12-31T00:00:00.000Z'),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      userAgent: CHROME_WINDOWS_UA,
      ipAddress: '127.0.0.1',
      ...overrides
    });
  };

  const seedCategory = async (userId: string, id: string, name: string, createdAt: Date) => {
    await db.insert(schema.categories).values({
      id,
      userId,
      name,
      type: 'expense',
      icon: 'fast-food-outline',
      color: '#f43f5e',
      serverRevision: 1,
      createdAt,
      updatedAt: createdAt
    });
  };

  const seedWallet = async (
    userId: string,
    id: string,
    name: string,
    balance: number,
    initialBalance: number,
    createdAt: Date
  ) => {
    await db.insert(schema.wallets).values({
      id,
      userId,
      name,
      type: 'cash',
      icon: 'wallet-outline',
      balance,
      initialBalance,
      serverRevision: 1,
      createdAt,
      updatedAt: createdAt
    });
  };

  const seedTransaction = async (
    userId: string,
    values: Omit<typeof schema.transactions.$inferInsert, 'userId' | 'serverRevision'>
  ) => {
    await db.insert(schema.transactions).values({ ...values, userId, serverRevision: 1 });
  };

  // One full domain set for a user; ids are shared across users on
  // purpose so isolation assertions prove namespace scoping, not id
  // uniqueness.
  const seedDomainSet = async (userId: string, marker: string) => {
    const categoryId = 'cat-shared';
    const walletId = 'wal-shared';
    const wallet2Id = 'wal2-shared';
    await seedCategory(
      userId,
      categoryId,
      `Category ${marker}`,
      new Date('2026-01-01T00:00:00.000Z')
    );
    await seedWallet(
      userId,
      walletId,
      `Wallet ${marker}`,
      123000,
      100000,
      new Date('2026-01-01T00:00:00.000Z')
    );
    await seedWallet(
      userId,
      wallet2Id,
      `Wallet2 ${marker}`,
      5000,
      5000,
      new Date('2026-01-02T00:00:00.000Z')
    );
    await seedTransaction(userId, {
      id: 'tx-shared-1',
      walletId,
      categoryId,
      amount: 50000,
      type: 'income',
      targetWalletId: null,
      notes: 'line, with "quote"',
      transactionDate: new Date('2026-01-03T00:00:00.000Z'),
      syncedAt: new Date('2026-01-03T01:00:00.000Z'),
      createdAt: new Date('2026-01-03T00:00:00.000Z'),
      updatedAt: new Date('2026-01-03T00:00:00.000Z')
    });
    await seedTransaction(userId, {
      id: 'tx-shared-2',
      walletId,
      categoryId: null,
      amount: 27000,
      type: 'expense',
      targetWalletId: null,
      notes: null,
      transactionDate: new Date('2026-01-04T00:00:00.000Z'),
      syncedAt: null,
      createdAt: new Date('2026-01-04T00:00:00.000Z'),
      updatedAt: new Date('2026-01-04T00:00:00.000Z')
    });
    await seedTransaction(userId, {
      id: 'tx-shared-3',
      walletId,
      categoryId: null,
      amount: 10000,
      type: 'transfer',
      targetWalletId: wallet2Id,
      notes: 'move',
      transactionDate: new Date('2026-01-05T00:00:00.000Z'),
      syncedAt: null,
      createdAt: new Date('2026-01-05T00:00:00.000Z'),
      updatedAt: new Date('2026-01-05T00:00:00.000Z')
    });
    await db.insert(schema.budgets).values({
      id: 'bud-shared',
      userId,
      categoryId,
      amount: 300000,
      period: 'monthly',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-01-31T00:00:00.000Z'),
      serverRevision: 1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z')
    });
    await db.insert(schema.tombstones).values({
      id: 'del-shared',
      userId,
      tableName: 'transactions',
      deletedAt: new Date('2026-01-06T00:00:00.000Z'),
      serverRevision: 1
    });
    return { categoryId, walletId, wallet2Id };
  };

  const countRowsForUser = async (userId: string) => ({
    transactions: (
      await db
        .select({ id: schema.transactions.id })
        .from(schema.transactions)
        .where(eq(schema.transactions.userId, userId))
    ).length,
    budgets: (
      await db
        .select({ id: schema.budgets.id })
        .from(schema.budgets)
        .where(eq(schema.budgets.userId, userId))
    ).length,
    tombstones: (
      await db
        .select({ id: schema.tombstones.id })
        .from(schema.tombstones)
        .where(eq(schema.tombstones.userId, userId))
    ).length,
    wallets: (
      await db
        .select({ id: schema.wallets.id })
        .from(schema.wallets)
        .where(eq(schema.wallets.userId, userId))
    ).length,
    categories: (
      await db
        .select({ id: schema.categories.id })
        .from(schema.categories)
        .where(eq(schema.categories.userId, userId))
    ).length
  });

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });
  });

  afterAll(async () => {
    // User delete cascades domain/auth rows; invites keep their row
    // with redeemedBy nulled, so remove the seeded invites explicitly.
    await pool.query('delete from invites where email like $1', [`acct-test-%-${userSuffix}%`]);
    await pool.query('delete from "user" where id like $1', [`acct-test-%-${userSuffix}`]);
    await pool.end();
  });

  it('export JSON: contract-shaped payload with exact counts, balances, tombstones, and no other-user rows', async () => {
    const userA = freshUserId('export-a');
    const userB = freshUserId('export-b');
    await seedUser(userA);
    await seedUser(userB);
    const a = await seedDomainSet(userA, 'A-ONLY-MARKER');
    await seedDomainSet(userB, 'B-ONLY-MARKER');

    const result = await exportMyDataCore(db, { userId: userA, format: 'json' });

    expect(result.mimeType).toBe('application/json');
    expect(result.fileName).toMatch(/^spendsense-export-\d+\.json$/);
    expect(result.content).not.toContain('B-ONLY-MARKER');

    const parsed = syncPayloadSchema.parse(JSON.parse(result.content));
    expect(parsed.categories.map((row) => row.id)).toEqual([a.categoryId]);
    expect(parsed.wallets.map((row) => row.id)).toEqual([a.walletId, a.wallet2Id]);
    expect(parsed.budgets.map((row) => row.id)).toEqual(['bud-shared']);
    expect(parsed.transactions.map((row) => row.id)).toEqual([
      'tx-shared-1',
      'tx-shared-2',
      'tx-shared-3'
    ]);
    expect(parsed.tombstones).toHaveLength(1);
    expect(parsed.tombstones[0]?.id).toBe('del-shared');
    expect(parsed.tombstones[0]?.tableName).toBe('transactions');

    const wallet = parsed.wallets.find((row) => row.id === a.walletId);
    expect(wallet?.balance).toBe(123000);
    expect(wallet?.initialBalance).toBe(100000);
    expect(wallet?.createdAt).toBeInstanceOf(Date);

    // M7a hardening: EVERY row in EVERY exported array must be free
    // of ownership/revision columns, not just the first wallet.
    const raw = JSON.parse(result.content) as Record<
      'categories' | 'wallets' | 'budgets' | 'transactions' | 'tombstones',
      Array<Record<string, unknown>>
    >;
    for (const table of [
      'categories',
      'wallets',
      'budgets',
      'transactions',
      'tombstones'
    ] as const) {
      expect(raw[table].length).toBeGreaterThan(0);
      for (const row of raw[table]) {
        expect(row).not.toHaveProperty('userId');
        expect(row).not.toHaveProperty('serverRevision');
      }
    }
  });

  it('export CSV: exact mobile header, notes quoting (comma + doubled quotes), nulls empty, exact row count', async () => {
    const userA = freshUserId('csv-a');
    await seedUser(userA);
    await seedDomainSet(userA, 'CSV');

    const result = await exportMyDataCore(db, { userId: userA, format: 'csv' });

    expect(result.mimeType).toBe('text/csv');
    expect(result.fileName).toMatch(/^spendsense-transactions-\d+\.csv$/);

    const lines = result.content.split('\n');
    expect(lines[0]).toBe(
      'ID,WalletID,CategoryID,Amount,Type,TargetWalletID,Notes,TransactionDate,CreatedAt,UpdatedAt'
    );
    const rows = lines.slice(1).filter((line) => line.length > 0);
    expect(rows).toHaveLength(3);

    expect(rows[0]).toBe(
      'tx-shared-1,wal-shared,cat-shared,50000,income,,"line, with ""quote""",2026-01-03T00:00:00.000Z,2026-01-03T00:00:00.000Z,2026-01-03T00:00:00.000Z'
    );
    // Null category/target/notes render as empty fields.
    expect(rows[1]).toBe(
      'tx-shared-2,wal-shared,,27000,expense,,,2026-01-04T00:00:00.000Z,2026-01-04T00:00:00.000Z,2026-01-04T00:00:00.000Z'
    );
    expect(rows[2]).toContain(',transfer,wal2-shared,"move",');
  });

  it('sessions list: only the caller rows, createdAt desc, current flag, device labels', async () => {
    const userA = freshUserId('sess-a');
    const userB = freshUserId('sess-b');
    await seedUser(userA);
    await seedUser(userB);
    await seedSession(userA, `sess-a-old-${userSuffix}`, {
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      userAgent: FIREFOX_LINUX_UA
    });
    await seedSession(userA, `sess-a-new-${userSuffix}`, {
      createdAt: new Date('2026-02-01T00:00:00.000Z'),
      userAgent: SAFARI_IPHONE_UA
    });
    await seedSession(userA, `sess-a-unknown-${userSuffix}`, {
      createdAt: new Date('2026-03-01T00:00:00.000Z'),
      userAgent: 'SomeBot/1.0'
    });
    await seedSession(userB, `sess-b-1-${userSuffix}`);

    const rows = await listMySessionsCore(db, {
      userId: userA,
      currentSessionId: `sess-a-new-${userSuffix}`
    });

    expect(rows.map((row) => row.id)).toEqual([
      `sess-a-unknown-${userSuffix}`,
      `sess-a-new-${userSuffix}`,
      `sess-a-old-${userSuffix}`
    ]);
    expect(rows.map((row) => row.current)).toEqual([false, true, false]);
    expect(rows[0]?.deviceLabel).toBe(UNKNOWN_DEVICE_LABEL);
    expect(rows[1]?.deviceLabel).toBe('Safari on iPhone');
    expect(rows[2]?.deviceLabel).toBe('Firefox on Linux');
    expect(rows[1]?.createdAtISO).toBe('2026-02-01T00:00:00.000Z');
    expect(rows[1]?.expiresAtISO).toBe('2026-12-31T00:00:00.000Z');

    const withoutCurrent = await listMySessionsCore(db, { userId: userA, currentSessionId: null });
    expect(withoutCurrent.every((row) => !row.current)).toBe(true);
  });

  it('sessions list tiebreak: equal createdAt orders by id ASC deterministically across calls (M7b)', async () => {
    const userId = freshUserId('sess-tie');
    await seedUser(userId);
    const sameInstant = new Date('2026-02-01T00:00:00.000Z');
    // Insert in REVERSE id order: without the id tiebreak the heap
    // scan order leaks insertion order and this assertion fails.
    for (const id of ['tie-z', 'tie-m', 'tie-a']) {
      await seedSession(userId, `${id}-${userSuffix}`, { createdAt: sameInstant });
    }

    const expected = [`tie-a-${userSuffix}`, `tie-m-${userSuffix}`, `tie-z-${userSuffix}`];
    const first = await listMySessionsCore(db, { userId, currentSessionId: null });
    const second = await listMySessionsCore(db, { userId, currentSessionId: null });
    expect(first.map((row) => row.id)).toEqual(expected);
    expect(second.map((row) => row.id)).toEqual(expected);
  });

  it('revoke: own session deleted, other user session untouched, nonexistent id is a no-op', async () => {
    const userA = freshUserId('revoke-a');
    const userB = freshUserId('revoke-b');
    await seedUser(userA);
    await seedUser(userB);
    const ownId = `revoke-own-${userSuffix}`;
    const otherId = `revoke-other-${userSuffix}`;
    await seedSession(userA, ownId);
    await seedSession(userB, otherId);

    expect(await revokeMySessionCore(db, { userId: userA, sessionId: ownId })).toEqual({
      revoked: true
    });
    expect(
      await db
        .select({ id: schema.authSession.id })
        .from(schema.authSession)
        .where(eq(schema.authSession.id, ownId))
    ).toHaveLength(0);

    expect(await revokeMySessionCore(db, { userId: userA, sessionId: otherId })).toEqual({
      revoked: false
    });
    expect(
      await db
        .select({ id: schema.authSession.id })
        .from(schema.authSession)
        .where(eq(schema.authSession.id, otherId))
    ).toHaveLength(1);

    expect(
      await revokeMySessionCore(db, { userId: userA, sessionId: `missing-${userSuffix}` })
    ).toEqual({
      revoked: false
    });
  });

  it('update profile: trims and persists the name, email untouched; blank and oversize rejected at the core', async () => {
    const userId = freshUserId('profile');
    await seedUser(userId, 'Before Name');

    const updated = await updateMyProfileCore(db, { userId, name: '  After Name  ' });
    expect(updated).toEqual({ name: 'After Name' });

    const [row] = await db
      .select({ name: schema.authUser.name, email: schema.authUser.email })
      .from(schema.authUser)
      .where(eq(schema.authUser.id, userId));
    expect(row?.name).toBe('After Name');
    expect(row?.email).toBe(`${userId}@example.invalid`);

    await expect(updateMyProfileCore(db, { userId, name: '   ' })).rejects.toThrow('Invalid');
    await expect(updateMyProfileCore(db, { userId, name: 'x'.repeat(101) })).rejects.toThrow(
      'Invalid'
    );

    // Rejections leave the stored row unchanged.
    const [after] = await db
      .select({ name: schema.authUser.name })
      .from(schema.authUser)
      .where(eq(schema.authUser.id, userId));
    expect(after?.name).toBe('After Name');
  });

  it('delete account: every scoped row gone incl. user, other user (same ids) untouched, invite retained nulled, retry-safe', async () => {
    const userA = freshUserId('delete-a');
    const userB = freshUserId('delete-b');
    await seedUser(userA);
    await seedUser(userB);
    await seedDomainSet(userA, 'DEL-A');
    await seedDomainSet(userB, 'DEL-B');
    await db.insert(schema.syncCounters).values({ userId: userA, revision: 9 });
    await db.insert(schema.syncRevisionBlocks).values({
      userId: userA,
      blockStart: 1,
      blockEnd: 2,
      state: 'finished'
    });
    await seedSession(userA, `delete-sess-${userSuffix}`);
    await db.insert(schema.authAccount).values({
      id: `delete-acct-${userSuffix}`,
      accountId: 'google-sub-a',
      providerId: 'google',
      userId: userA
    });
    const inviteId = `delete-invite-${userSuffix}`;
    await db.insert(schema.invites).values({
      id: inviteId,
      email: `${userA}@example.invalid`,
      createdBy: 'seed',
      redeemedByUserId: userA,
      redeemedAt: new Date('2026-01-01T00:00:00.000Z')
    });
    const verificationId = `delete-verification-${userSuffix}`;
    await db.insert(schema.authVerification).values({
      id: verificationId,
      identifier: `verify-${userSuffix}`,
      value: 'kept',
      expiresAt: new Date('2026-12-31T00:00:00.000Z')
    });

    expect(await deleteMyAccountCore(db, { userId: userA })).toEqual({ deleted: true });

    expect(await countRowsForUser(userA)).toEqual({
      transactions: 0,
      budgets: 0,
      tombstones: 0,
      wallets: 0,
      categories: 0
    });
    expect(
      await db
        .select({ userId: schema.syncRevisionBlocks.userId })
        .from(schema.syncRevisionBlocks)
        .where(eq(schema.syncRevisionBlocks.userId, userA))
    ).toHaveLength(0);
    expect(
      await db
        .select({ userId: schema.syncCounters.userId })
        .from(schema.syncCounters)
        .where(eq(schema.syncCounters.userId, userA))
    ).toHaveLength(0);
    expect(
      await db
        .select({ id: schema.authSession.id })
        .from(schema.authSession)
        .where(eq(schema.authSession.userId, userA))
    ).toHaveLength(0);
    expect(
      await db
        .select({ id: schema.authAccount.id })
        .from(schema.authAccount)
        .where(eq(schema.authAccount.userId, userA))
    ).toHaveLength(0);
    expect(
      await db
        .select({ id: schema.authUser.id })
        .from(schema.authUser)
        .where(eq(schema.authUser.id, userA))
    ).toHaveLength(0);

    // The other user keeps every row, including the same domain ids.
    expect(await countRowsForUser(userB)).toEqual({
      transactions: 3,
      budgets: 1,
      tombstones: 1,
      wallets: 2,
      categories: 1
    });
    expect(
      await db
        .select({ id: schema.authUser.id })
        .from(schema.authUser)
        .where(eq(schema.authUser.id, userB))
    ).toHaveLength(1);

    // Invite row retained with the FK SET NULL applied; verification untouched.
    const [invite] = await db
      .select({ redeemedByUserId: schema.invites.redeemedByUserId })
      .from(schema.invites)
      .where(eq(schema.invites.id, inviteId));
    expect(invite).toBeDefined();
    expect(invite?.redeemedByUserId).toBeNull();
    expect(
      await db
        .select({ id: schema.authVerification.id })
        .from(schema.authVerification)
        .where(eq(schema.authVerification.id, verificationId))
    ).toHaveLength(1);

    // Sequential scoped deletes are idempotent: a retry after a partial
    // failure (or a double submit) converges without error.
    expect(await deleteMyAccountCore(db, { userId: userA })).toEqual({ deleted: true });
    expect((await countRowsForUser(userB)).transactions).toBe(3);
  });
});
