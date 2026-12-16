import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { applySyncPush } from './apply-push.server';
import { syncPayloadSchema, type SyncPayload } from './sync-contract';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `push-test-a-${userSuffix}`;
const userB = `push-test-b-${userSuffix}`;

const makePayload = (partial: Record<string, unknown> = {}): SyncPayload =>
  syncPayloadSchema.parse({
    tombstones: [],
    categories: [],
    wallets: [],
    budgets: [],
    transactions: [],
    ...partial
  });

const walletItem = (id: string, updatedAtMs: number, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Wallet ${id}`,
  type: 'cash',
  icon: 'wallet-outline',
  balance: 0,
  initialBalance: 100000,
  createdAt: new Date(500),
  updatedAt: new Date(updatedAtMs),
  ...extra
});

const categoryItem = (id: string, updatedAtMs: number, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Category ${id}`,
  type: 'expense',
  icon: 'fast-food-outline',
  color: '#f43f5e',
  createdAt: new Date(500),
  updatedAt: new Date(updatedAtMs),
  ...extra
});

const txItem = (
  id: string,
  walletId: string,
  amount: number,
  type: string,
  updatedAtMs: number,
  extra: Record<string, unknown> = {}
) => ({
  id,
  walletId,
  categoryId: null,
  amount,
  type,
  targetWalletId: null,
  notes: null,
  transactionDate: new Date(1000),
  syncedAt: null,
  createdAt: new Date(500),
  updatedAt: new Date(updatedAtMs),
  ...extra
});

const budgetItem = (id: string, categoryId: string, updatedAtMs: number) => ({
  id,
  categoryId,
  amount: 300000,
  period: 'monthly',
  startDate: new Date(0),
  endDate: new Date(2592000000),
  createdAt: new Date(500),
  updatedAt: new Date(updatedAtMs)
});

const tombstoneItem = (id: string, tableName: string, deletedAtMs: number) => ({
  id,
  tableName,
  deletedAt: new Date(deletedAtMs)
});

describe.skipIf(!testDatabaseUrl)('applySyncPush (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const getWallet = async (userId: string, id: string) => {
    const [row] = await db
      .select()
      .from(schema.wallets)
      .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.id, id)));
    return row;
  };

  const getCategory = async (userId: string, id: string) => {
    const [row] = await db
      .select()
      .from(schema.categories)
      .where(and(eq(schema.categories.userId, userId), eq(schema.categories.id, id)));
    return row;
  };

  const getTransaction = async (userId: string, id: string) => {
    const [row] = await db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.id, id)));
    return row;
  };

  const getBudget = async (userId: string, id: string) => {
    const [row] = await db
      .select()
      .from(schema.budgets)
      .where(and(eq(schema.budgets.userId, userId), eq(schema.budgets.id, id)));
    return row;
  };

  const getTombstone = async (userId: string, id: string) => {
    const [row] = await db
      .select()
      .from(schema.tombstones)
      .where(and(eq(schema.tombstones.userId, userId), eq(schema.tombstones.id, id)));
    return row;
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });

    await db.insert(schema.authUser).values([
      { id: userA, name: 'Push Test A', email: `${userA}@example.invalid` },
      { id: userB, name: 'Push Test B', email: `${userB}@example.invalid` }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('push then re-push of the same batch is idempotent (state and balances equal)', async () => {
    const walletId = `idem-wallet-${userSuffix}`;
    const categoryId = `idem-category-${userSuffix}`;
    const incomeId = `idem-income-${userSuffix}`;
    const expenseId = `idem-expense-${userSuffix}`;
    const tombstoneId = `idem-deleted-tx-${userSuffix}`;

    const batch = makePayload({
      tombstones: [tombstoneItem(tombstoneId, 'transactions', 9000)],
      categories: [categoryItem(categoryId, 1000)],
      wallets: [walletItem(walletId, 1000, { initialBalance: 100000, balance: 999999 })],
      transactions: [
        txItem(incomeId, walletId, 50000, 'income', 1000, { categoryId }),
        txItem(expenseId, walletId, 20000, 'expense', 1100, { categoryId })
      ]
    });

    const first = await applySyncPush(db, { userId: userA, deviceId: 'dev-1', changes: batch });
    // One applied count per source item that wrote: tombstone insert,
    // category, wallet, and both transactions.
    expect(first.applied).toBe(5);
    expect(first.skipped).toBe(0);
    expect(first.revision).toBeGreaterThan(0);
    // Payload balance 999999 is overwritten by recalculation:
    // 100000 initial + 50000 income - 20000 expense.
    expect((await getWallet(userA, walletId))?.balance).toBe(130000);

    const snapshot = async () => ({
      wallet: await getWallet(userA, walletId),
      category: await getCategory(userA, categoryId),
      income: await getTransaction(userA, incomeId),
      expense: await getTransaction(userA, expenseId),
      tombstone: await getTombstone(userA, tombstoneId)
    });
    const before = await snapshot();

    const second = await applySyncPush(db, { userId: userA, deviceId: 'dev-1', changes: batch });
    expect(second.applied).toBe(0);
    expect(second.skipped).toBe(5);
    expect(second.revision).toBe(first.revision);
    expect(await snapshot()).toEqual(before);
    expect((await getWallet(userA, walletId))?.balance).toBe(130000);
  });

  it('LWW: older incoming record loses; tombstone blocks older and equal edits', async () => {
    const walletId = `lww-wallet-${userSuffix}`;

    await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, 2000, { name: 'Newer' })] })
    });

    const older = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, 1000, { name: 'Older' })] })
    });
    expect(older.applied).toBe(0);
    expect(older.skipped).toBe(1);
    expect((await getWallet(userA, walletId))?.name).toBe('Newer');

    const deleted = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ tombstones: [tombstoneItem(walletId, 'wallets', 3000)] })
    });
    expect(deleted.applied).toBe(1);
    expect(deleted.skipped).toBe(0);
    expect(await getWallet(userA, walletId)).toBeUndefined();
    expect(await getTombstone(userA, walletId)).toBeDefined();

    const blockedOlder = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, 2500, { name: 'Zombie' })] })
    });
    expect(blockedOlder.applied).toBe(0);
    expect(blockedOlder.skipped).toBe(1);
    expect(await getWallet(userA, walletId)).toBeUndefined();

    // deletedAt == updatedAt: the tombstone still wins (>=), mirroring mobile.
    const blockedEqual = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, 3000, { name: 'Equal' })] })
    });
    expect(blockedEqual.applied).toBe(0);
    expect(await getWallet(userA, walletId)).toBeUndefined();
    expect((await getTombstone(userA, walletId))?.deletedAt.getTime()).toBe(3000);
  });

  it('parent tombstone with active child is skipped and writes no tombstone', async () => {
    const walletId = `guard-wallet-${userSuffix}`;
    const categoryId = `guard-category-${userSuffix}`;
    const txId = `guard-tx-${userSuffix}`;
    const budgetId = `guard-budget-${userSuffix}`;

    await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({
        categories: [categoryItem(categoryId, 1000)],
        wallets: [walletItem(walletId, 1000)],
        budgets: [budgetItem(budgetId, categoryId, 1000)],
        transactions: [txItem(txId, walletId, 10000, 'expense', 1000)]
      })
    });
    expect(await getBudget(userA, budgetId)).toBeDefined();

    // Wallet deletion is guard-blocked by the transaction referencing it.
    const walletDelete = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ tombstones: [tombstoneItem(walletId, 'wallets', 5000)] })
    });
    expect(walletDelete.applied).toBe(0);
    expect(walletDelete.skipped).toBe(1);
    expect(await getWallet(userA, walletId)).toBeDefined();
    expect(await getTombstone(userA, walletId)).toBeUndefined();

    // Category deletion is guard-blocked by the budget referencing it
    // (the transaction deliberately carries no categoryId here).
    const categoryDelete = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ tombstones: [tombstoneItem(categoryId, 'categories', 5000)] })
    });
    expect(categoryDelete.applied).toBe(0);
    expect(categoryDelete.skipped).toBe(1);
    expect(await getCategory(userA, categoryId)).toBeDefined();
    expect(await getTombstone(userA, categoryId)).toBeUndefined();
  });

  it("user B cannot see or overwrite user A's rows with the same ids", async () => {
    const sharedWalletId = `shared-wallet-${userSuffix}`;
    const sharedTxId = `shared-tx-${userSuffix}`;
    const deleteWalletId = `shared-delete-wallet-${userSuffix}`;

    await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-a',
      changes: makePayload({
        wallets: [
          walletItem(sharedWalletId, 1000, { name: 'A wallet', initialBalance: 100000 }),
          walletItem(deleteWalletId, 1000, { name: 'A deletable' })
        ],
        transactions: [txItem(sharedTxId, sharedWalletId, 10000, 'income', 1000)]
      })
    });

    await applySyncPush(db, {
      userId: userB,
      deviceId: 'dev-b',
      changes: makePayload({
        wallets: [
          walletItem(sharedWalletId, 1000, { name: 'B wallet', initialBalance: 200000 }),
          walletItem(deleteWalletId, 1000, { name: 'B deletable' })
        ],
        transactions: [txItem(sharedTxId, sharedWalletId, 70000, 'income', 1000)]
      })
    });

    // Same client ids coexist in both namespaces; balances stay separate.
    expect((await getWallet(userA, sharedWalletId))?.name).toBe('A wallet');
    expect((await getWallet(userA, sharedWalletId))?.balance).toBe(110000);
    expect((await getWallet(userB, sharedWalletId))?.name).toBe('B wallet');
    expect((await getWallet(userB, sharedWalletId))?.balance).toBe(270000);

    // B's newer record updates only B's row.
    await applySyncPush(db, {
      userId: userB,
      deviceId: 'dev-b',
      changes: makePayload({
        wallets: [walletItem(sharedWalletId, 2000, { name: 'B takeover', initialBalance: 200000 })]
      })
    });
    expect((await getWallet(userB, sharedWalletId))?.name).toBe('B takeover');
    expect((await getWallet(userA, sharedWalletId))?.name).toBe('A wallet');
    expect((await getWallet(userA, sharedWalletId))?.balance).toBe(110000);

    // B's tombstone deletes only B's row and writes only B's tombstone.
    const tombstoneResult = await applySyncPush(db, {
      userId: userB,
      deviceId: 'dev-b',
      changes: makePayload({ tombstones: [tombstoneItem(deleteWalletId, 'wallets', 9000)] })
    });
    expect(tombstoneResult.applied).toBe(1);
    expect(await getWallet(userB, deleteWalletId)).toBeUndefined();
    expect(await getTombstone(userB, deleteWalletId)).toBeDefined();
    expect(await getWallet(userA, deleteWalletId)).toBeDefined();
    expect(await getTombstone(userA, deleteWalletId)).toBeUndefined();
  });

  it('future-dated updatedAt wins LWW but revisions strictly advance', async () => {
    const walletId = `future-wallet-${userSuffix}`;
    const futureMs = 4102444800000; // 2100-01-01T00:00:00.000Z

    const first = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, 1000, { name: 'Present' })] })
    });

    const second = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, futureMs, { name: 'Future' })] })
    });
    expect(second.applied).toBe(1);
    expect(second.revision).toBeGreaterThan(first.revision);

    const wallet = await getWallet(userA, walletId);
    expect(wallet?.name).toBe('Future');
    expect(wallet?.serverRevision).toBe(second.revision);

    // A merely-present edit now loses to the future-dated row, and the
    // pull cursor never moves backwards.
    const third = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({ wallets: [walletItem(walletId, 2000, { name: 'Stale' })] })
    });
    expect(third.applied).toBe(0);
    expect(third.revision).toBeGreaterThanOrEqual(second.revision);
    expect((await getWallet(userA, walletId))?.name).toBe('Future');
  });

  it('tombstone clearing is independent: a record losing to existing still clears the tombstone', async () => {
    const walletId = `clear-wallet-${userSuffix}`;

    // Seed the coexisting state directly: existing record at 2000 with a
    // stale tombstone at 1000 (mobile reaches this state by clearing on a
    // later edit; here incoming=1500 sits between them).
    await db.insert(schema.wallets).values({
      id: walletId,
      userId: userA,
      name: 'Existing',
      type: 'cash',
      icon: 'wallet-outline',
      balance: 100000,
      initialBalance: 100000,
      serverRevision: 1,
      createdAt: new Date(500),
      updatedAt: new Date(2000)
    });
    await db.insert(schema.tombstones).values({
      id: walletId,
      userId: userA,
      tableName: 'wallets',
      deletedAt: new Date(1000),
      serverRevision: 2
    });

    const result = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({
        wallets: [walletItem(walletId, 1500, { name: 'Incoming' })]
      })
    });

    // The clear itself is a server write, so the item counts as applied
    // even though the record loses LWW to the existing row.
    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(0);

    const wallet = await getWallet(userA, walletId);
    expect(wallet?.name).toBe('Existing');
    expect(wallet?.updatedAt.getTime()).toBe(2000);
    expect(await getTombstone(userA, walletId)).toBeUndefined();
  });

  it("another user's child with the same wallet id does not guard-block this user's delete", async () => {
    const walletId = `guard-shared-wallet-${userSuffix}`;
    const categoryId = `guard-b-category-${userSuffix}`;
    const txId = `guard-b-tx-${userSuffix}`;

    // A: wallet only, no transactions in A's namespace.
    await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-a',
      changes: makePayload({
        wallets: [walletItem(walletId, 1000, { name: 'A wallet' })]
      })
    });

    // B: same wallet id plus a transaction referencing it (B's namespace).
    await applySyncPush(db, {
      userId: userB,
      deviceId: 'dev-b',
      changes: makePayload({
        categories: [categoryItem(categoryId, 1000)],
        wallets: [walletItem(walletId, 1000, { name: 'B wallet' })],
        transactions: [txItem(txId, walletId, 5000, 'income', 1000)]
      })
    });

    const result = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-a',
      changes: makePayload({ tombstones: [tombstoneItem(walletId, 'wallets', 5000)] })
    });

    expect(result.applied).toBe(1);
    expect(result.skipped).toBe(0);
    expect(await getWallet(userA, walletId)).toBeUndefined();
    expect(await getTombstone(userA, walletId)).toBeDefined();
    // B's rows are untouched by A's delete.
    expect(await getWallet(userB, walletId)).toBeDefined();
    expect(await getTransaction(userB, txId)).toBeDefined();
  });

  it('mid-batch FK failure: earlier writes persist and a corrected re-push converges', async () => {
    const categoryId = `fail-category-${userSuffix}`;
    const walletId = `fail-wallet-${userSuffix}`;
    const txId = `fail-tx-${userSuffix}`;

    const badBatch = makePayload({
      categories: [categoryItem(categoryId, 1000)],
      transactions: [txItem(txId, walletId, 40000, 'income', 1000)]
    });

    // The transaction references a wallet that does not exist: the
    // composite FK rejects it and the push throws mid-batch.
    await expect(
      applySyncPush(db, { userId: userA, deviceId: 'dev-1', changes: badBatch })
    ).rejects.toThrow();

    // Parent-first order means the category statement already committed.
    expect(await getCategory(userA, categoryId)).toBeDefined();
    expect(await getTransaction(userA, txId)).toBeUndefined();

    const goodBatch = makePayload({
      categories: [categoryItem(categoryId, 1000)],
      wallets: [walletItem(walletId, 1000, { initialBalance: 100000 })],
      transactions: [txItem(txId, walletId, 40000, 'income', 1000)]
    });
    const result = await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: goodBatch
    });

    // Category re-pushes at the same updatedAt (skipped, no duplicate);
    // wallet and transaction now apply.
    expect(result.applied).toBe(2);
    expect(result.skipped).toBe(1);
    expect(await getCategory(userA, categoryId)).toBeDefined();
    expect(await getTransaction(userA, txId)).toBeDefined();
    expect((await getWallet(userA, walletId))?.balance).toBe(140000);

    const categoryRows = await db
      .select()
      .from(schema.categories)
      .where(and(eq(schema.categories.userId, userA), eq(schema.categories.id, categoryId)));
    expect(categoryRows).toHaveLength(1);
    const txRows = await db
      .select()
      .from(schema.transactions)
      .where(and(eq(schema.transactions.userId, userA), eq(schema.transactions.id, txId)));
    expect(txRows).toHaveLength(1);
  });

  // WHY concurrent same-user pushes converge: the chosen push mode is
  // sequential statements with no interactive transaction spanning the
  // batch (neon-http limitation, TEMPLATE.md §Driver), so two pushes
  // for one user can interleave. Revision blocks stay disjoint
  // because the counter advance is one atomic statement. Balances
  // converge because recalculation is ONE atomic UPDATE per wallet:
  // its single-statement snapshot plus row-lock writer ordering
  // guarantee the final writer's computation includes all inserts
  // committed before its snapshot, and any later insert belongs to a
  // push whose recalc statement snapshots after it — so the final
  // balance is exact once all pushes land. Snapshot-planned row
  // decisions are separately guarded by DB-level LWW conditionals
  // (C1). Pinned by the looped tests below.
  it('looped concurrent same-user pushes converge to the exact balance every iteration', async () => {
    for (let iteration = 0; iteration < 10; iteration += 1) {
      const walletId = `conc-loop-wallet-${userSuffix}-${iteration}`;
      const incomeTxId = `conc-loop-income-${userSuffix}-${iteration}`;
      const expenseTxId = `conc-loop-expense-${userSuffix}-${iteration}`;

      await applySyncPush(db, {
        userId: userA,
        deviceId: 'dev-1',
        changes: makePayload({
          wallets: [walletItem(walletId, 1000, { initialBalance: 100000 })]
        })
      });

      const [first, second] = await Promise.all([
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-1',
          changes: makePayload({
            transactions: [txItem(incomeTxId, walletId, 10000, 'income', 1000)]
          })
        }),
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-2',
          changes: makePayload({
            transactions: [txItem(expenseTxId, walletId, 3000, 'expense', 1000)]
          })
        })
      ]);

      const where = `iteration ${iteration}`;
      const incomeTx = await getTransaction(userA, incomeTxId);
      const expenseTx = await getTransaction(userA, expenseTxId);
      expect(incomeTx, where).toBeDefined();
      expect(expenseTx, where).toBeDefined();
      expect(incomeTx?.serverRevision, where).not.toBe(expenseTx?.serverRevision);
      expect(first.revision, where).not.toBe(second.revision);

      // 100000 initial + 10000 income - 3000 expense, exact every time.
      expect((await getWallet(userA, walletId))?.balance, where).toBe(107000);
    }
  });

  it('concurrent pushes converge exactly over a large pre-seeded ledger', async () => {
    const walletId = `conc-heavy-wallet-${userSuffix}`;
    const seededCount = 2000;

    await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({
        wallets: [walletItem(walletId, 1000, { initialBalance: 50000 })]
      })
    });

    // Seed a large ledger directly so each push's recalculation has a
    // wide read window (the interleaving the atomic statement closes).
    await db.insert(schema.transactions).values(
      Array.from({ length: seededCount }, (_, index) => ({
        id: `heavy-seed-${userSuffix}-${index}`,
        userId: userA,
        walletId,
        amount: 100,
        type: 'income' as const,
        transactionDate: new Date(1000),
        createdAt: new Date(500),
        updatedAt: new Date(1000),
        serverRevision: 0
      }))
    );

    let expected = 50000 + seededCount * 100;
    for (let iteration = 0; iteration < 5; iteration += 1) {
      const incomeTxId = `conc-heavy-income-${userSuffix}-${iteration}`;
      const expenseTxId = `conc-heavy-expense-${userSuffix}-${iteration}`;

      await Promise.all([
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-1',
          changes: makePayload({
            transactions: [txItem(incomeTxId, walletId, 1000, 'income', 1000)]
          })
        }),
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-2',
          changes: makePayload({
            transactions: [txItem(expenseTxId, walletId, 400, 'expense', 1000)]
          })
        })
      ]);

      expected += 1000 - 400;
      const where = `heavy iteration ${iteration}`;
      expect(await getTransaction(userA, incomeTxId), where).toBeDefined();
      expect(await getTransaction(userA, expenseTxId), where).toBeDefined();
      expect((await getWallet(userA, walletId))?.balance, where).toBe(expected);
    }
  });

  it('looped concurrent same-row wallet pushes: the newer edit always wins', async () => {
    for (let iteration = 0; iteration < 20; iteration += 1) {
      const walletId = `lww-race-wallet-${userSuffix}-${iteration}`;

      await applySyncPush(db, {
        userId: userA,
        deviceId: 'dev-1',
        changes: makePayload({
          wallets: [walletItem(walletId, 1000, { name: 'Seed' })]
        })
      });

      // Both pushes snapshot-see @1000 and plan to apply; only the
      // DB-level conditional (EXCLUDED.updated_at > wallets.updated_at)
      // can stop the older edit from overwriting a concurrently
      // written newer row.
      await Promise.all([
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-1',
          changes: makePayload({
            wallets: [walletItem(walletId, 2000, { name: 'Newer' })]
          })
        }),
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-2',
          changes: makePayload({
            wallets: [walletItem(walletId, 1500, { name: 'Older' })]
          })
        })
      ]);

      const row = await getWallet(userA, walletId);
      expect(row?.name, `iteration ${iteration}`).toBe('Newer');
      expect(row?.updatedAt.getTime(), `iteration ${iteration}`).toBe(2000);
    }
  });

  it('looped concurrent same-row transaction pushes: the newer edit always wins', async () => {
    const walletId = `lww-race-tx-wallet-${userSuffix}`;

    await applySyncPush(db, {
      userId: userA,
      deviceId: 'dev-1',
      changes: makePayload({
        wallets: [walletItem(walletId, 1000, { initialBalance: 100000 })]
      })
    });

    for (let iteration = 0; iteration < 10; iteration += 1) {
      const txId = `lww-race-tx-${userSuffix}-${iteration}`;

      await applySyncPush(db, {
        userId: userA,
        deviceId: 'dev-1',
        changes: makePayload({
          transactions: [txItem(txId, walletId, 10000, 'income', 1000, { notes: 'Seed' })]
        })
      });

      await Promise.all([
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-1',
          changes: makePayload({
            transactions: [txItem(txId, walletId, 10000, 'income', 2000, { notes: 'Newer' })]
          })
        }),
        applySyncPush(db, {
          userId: userA,
          deviceId: 'dev-2',
          changes: makePayload({
            transactions: [txItem(txId, walletId, 10000, 'income', 1500, { notes: 'Older' })]
          })
        })
      ]);

      const row = await getTransaction(userA, txId);
      expect(row?.notes, `iteration ${iteration}`).toBe('Newer');
      expect(row?.updatedAt.getTime(), `iteration ${iteration}`).toBe(2000);
    }
  });
});
