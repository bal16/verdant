import { and, eq } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { transactions, wallets } from '../db/schema';

// Recomputes every wallet balance of one user from stored rows only:
//   balance = initialBalance + income - expense - transferOut + transferIn
//
// This mirrors `recalculateAllWalletBalances` in the mobile
// services/ledger.service.ts exactly, scoped to a single user:
// - every wallet is totalled, including wallets with no transactions
//   (they reset to initialBalance);
// - a transfer subtracts from the source wallet even when
//   targetWalletId is null, and credits the target only when set;
// - movements referencing a wallet outside the user's set are
//   ignored (the composite FKs normally make that impossible).
//
// The denormalized balance pushed by a client is never trusted.
// Updates are scoped by the (userId, id) composite PK, so another
// user's wallet that happens to share the same client id is never
// touched. Statements run sequentially per the Task 2 chosen push
// mode (no driver-specific transaction branching).
export const recalculateUserWalletBalances = async (db: Db, userId: string): Promise<void> => {
  const userWallets = await db.select().from(wallets).where(eq(wallets.userId, userId));
  const userTransactions = await db
    .select()
    .from(transactions)
    .where(eq(transactions.userId, userId));

  const balanceByWalletId = new Map<string, number>();
  for (const wallet of userWallets) {
    balanceByWalletId.set(wallet.id, wallet.initialBalance);
  }

  for (const txn of userTransactions) {
    if (txn.type === 'income') {
      const current = balanceByWalletId.get(txn.walletId);
      if (current !== undefined) {
        balanceByWalletId.set(txn.walletId, current + txn.amount);
      }
    } else if (txn.type === 'expense') {
      const current = balanceByWalletId.get(txn.walletId);
      if (current !== undefined) {
        balanceByWalletId.set(txn.walletId, current - txn.amount);
      }
    } else if (txn.type === 'transfer') {
      const sourceCurrent = balanceByWalletId.get(txn.walletId);
      if (sourceCurrent !== undefined) {
        balanceByWalletId.set(txn.walletId, sourceCurrent - txn.amount);
      }
      if (txn.targetWalletId) {
        const targetCurrent = balanceByWalletId.get(txn.targetWalletId);
        if (targetCurrent !== undefined) {
          balanceByWalletId.set(txn.targetWalletId, targetCurrent + txn.amount);
        }
      }
    }
  }

  for (const wallet of userWallets) {
    const computedBalance = balanceByWalletId.get(wallet.id) ?? wallet.initialBalance;
    if (computedBalance !== wallet.balance) {
      await db
        .update(wallets)
        .set({ balance: computedBalance })
        .where(and(eq(wallets.userId, userId), eq(wallets.id, wallet.id)));
    }
  }
};
