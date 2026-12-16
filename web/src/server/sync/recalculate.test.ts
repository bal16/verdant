import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { recalculateUserWalletBalances } from './recalculate.server';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `recalc-test-a-${userSuffix}`;
const userB = `recalc-test-b-${userSuffix}`;

// Shared wallet id under both users: the composite (userId, id) PK
// must keep user B's row invisible to user A's recalculation.
const sharedWalletId = `wallet-shared-${userSuffix}`;
const walletA2 = `wallet-a2-${userSuffix}`;
const walletA3 = `wallet-a3-${userSuffix}`;
const categoryExpense = `category-expense-${userSuffix}`;
const categoryIncome = `category-income-${userSuffix}`;

const expectedBalances: Record<string, number> = {
  // 100000 initial + 500000 income - 75000 expense - 200000 transfer out
  // + 30000 transfer in - 5000 transfer with no target (mobile subtracts
  // the source leg even when targetWalletId is null) + 0 self-transfer
  // (both legs hit this wallet and net out, exactly as in mobile JS)
  [sharedWalletId]: 350000,
  // 50000 initial + 200000 transfer in - 30000 transfer out - 10000 expense
  [walletA2]: 210000,
  // No transactions at all: resets to initialBalance.
  [walletA3]: 777000
};

describe.skipIf(!testDatabaseUrl)('recalculateUserWalletBalances (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;

  const balanceOf = async (userId: string, walletId: string): Promise<number | undefined> => {
    const [wallet] = await db
      .select({ balance: schema.wallets.balance })
      .from(schema.wallets)
      .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.id, walletId)));
    return wallet?.balance;
  };

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });

    await db.insert(schema.authUser).values([
      { id: userA, name: 'Recalc Test A', email: `${userA}@example.invalid` },
      { id: userB, name: 'Recalc Test B', email: `${userB}@example.invalid` }
    ]);

    // Deliberately stale balances: recalculation must overwrite them
    // from initialBalance + transactions, never trust the stored value.
    await db.insert(schema.wallets).values([
      {
        id: sharedWalletId,
        userId: userA,
        name: 'A main',
        initialBalance: 100000,
        balance: 999999
      },
      { id: walletA2, userId: userA, name: 'A second', initialBalance: 50000, balance: -123 },
      { id: walletA3, userId: userA, name: 'A untouched', initialBalance: 777000, balance: 0 },
      {
        id: sharedWalletId,
        userId: userB,
        name: 'B main',
        initialBalance: 40000,
        balance: 424242
      }
    ]);

    await db.insert(schema.categories).values([
      {
        id: categoryExpense,
        userId: userA,
        name: 'Food',
        type: 'expense',
        icon: 'food',
        color: '#f43f5e'
      },
      {
        id: categoryIncome,
        userId: userA,
        name: 'Salary',
        type: 'income',
        icon: 'job',
        color: '#10b981'
      }
    ]);

    const day = new Date('2026-01-15T00:00:00.000Z');
    await db.insert(schema.transactions).values([
      {
        id: `tx-income-${userSuffix}`,
        userId: userA,
        walletId: sharedWalletId,
        categoryId: categoryIncome,
        amount: 500000,
        type: 'income',
        transactionDate: day
      },
      {
        id: `tx-expense-${userSuffix}`,
        userId: userA,
        walletId: sharedWalletId,
        categoryId: categoryExpense,
        amount: 75000,
        type: 'expense',
        transactionDate: day
      },
      {
        id: `tx-transfer-out-${userSuffix}`,
        userId: userA,
        walletId: sharedWalletId,
        amount: 200000,
        type: 'transfer',
        targetWalletId: walletA2,
        transactionDate: day
      },
      {
        id: `tx-transfer-in-${userSuffix}`,
        userId: userA,
        walletId: walletA2,
        amount: 30000,
        type: 'transfer',
        targetWalletId: sharedWalletId,
        transactionDate: day
      },
      {
        id: `tx-transfer-no-target-${userSuffix}`,
        userId: userA,
        walletId: sharedWalletId,
        amount: 5000,
        type: 'transfer',
        transactionDate: day
      },
      {
        id: `tx-self-transfer-${userSuffix}`,
        userId: userA,
        walletId: sharedWalletId,
        amount: 12345,
        type: 'transfer',
        targetWalletId: sharedWalletId,
        transactionDate: day
      },
      {
        id: `tx-a2-expense-${userSuffix}`,
        userId: userA,
        walletId: walletA2,
        categoryId: categoryExpense,
        amount: 10000,
        type: 'expense',
        transactionDate: day
      },
      {
        id: `tx-b-income-${userSuffix}`,
        userId: userB,
        walletId: sharedWalletId,
        amount: 60000,
        type: 'income',
        transactionDate: day
      }
    ]);
  });

  afterAll(async () => {
    await pool.query('delete from "user" where id in ($1, $2)', [userA, userB]);
    await pool.end();
  });

  it('transfer affects both wallets; income/expense signs correct; empty wallet resets', async () => {
    await recalculateUserWalletBalances(db, userA);

    expect(await balanceOf(userA, sharedWalletId)).toBe(expectedBalances[sharedWalletId]);
    expect(await balanceOf(userA, walletA2)).toBe(expectedBalances[walletA2]);
    expect(await balanceOf(userA, walletA3)).toBe(expectedBalances[walletA3]);
  });

  it("leaves the other user's wallets untouched, even with the same wallet id", async () => {
    // B's stale balance (424242) must survive A's recalculation; B's own
    // correct balance would be 40000 + 60000, computed only when B runs.
    expect(await balanceOf(userB, sharedWalletId)).toBe(424242);

    await recalculateUserWalletBalances(db, userB);
    expect(await balanceOf(userB, sharedWalletId)).toBe(100000);
    // And A's rows are themselves untouched by B's run.
    expect(await balanceOf(userA, sharedWalletId)).toBe(expectedBalances[sharedWalletId]);
  });

  it('is idempotent: a second run converges to the same balances', async () => {
    await recalculateUserWalletBalances(db, userA);

    expect(await balanceOf(userA, sharedWalletId)).toBe(expectedBalances[sharedWalletId]);
    expect(await balanceOf(userA, walletA2)).toBe(expectedBalances[walletA2]);
    expect(await balanceOf(userA, walletA3)).toBe(expectedBalances[walletA3]);
  });
});
