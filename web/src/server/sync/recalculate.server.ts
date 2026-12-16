import { and, eq, sql } from 'drizzle-orm';

import type { Db } from '../db/client.server';
import { transactions, wallets } from '../db/schema';

// Recomputes every wallet balance of one user from stored rows only:
//   balance = initialBalance + income - expense - transferOut + transferIn
//
// This mirrors `recalculateAllWalletBalances` in the mobile
// services/ledger.service.ts exactly, scoped to a single user:
// - every wallet is totalled, including wallets with no transactions
//   (they reset to initialBalance: the SUM subqueries are empty, so
//   COALESCE contributes 0);
// - a transfer subtracts from the source wallet even when
//   targetWalletId is null (source-leg subquery), and credits the
//   target only when set (target-leg subquery matches nothing for a
//   null target);
// - the two transfer legs are independent subqueries, exactly like
//   the mobile JS loop, so a self-transfer (walletId =
//   targetWalletId) subtracts and re-adds the same amount and nets 0;
// - movements referencing a wallet outside the user's set are
//   ignored: each statement updates one existing wallet row of this
//   user, and both subqueries correlate on that row (the composite
//   FKs normally make dangling references impossible anyway).
//
// The denormalized balance pushed by a client is never trusted.
// Updates are scoped by the (userId, id) composite PK, so another
// user's wallet that happens to share the same client id is never
// touched.
//
// Atomicity (why this is one UPDATE per wallet instead of a JS
// read-compute-write): each wallet's balance is computed by a SINGLE
// statement whose subqueries snapshot the user's transactions as of
// that statement. Concurrent pushes cannot leave a stale balance
// behind, because of row-lock writer ordering: the final writer's
// computation includes all inserts committed before its snapshot,
// and any later insert belongs to a push whose own recalc statement
// snapshots after it (pushes recalc last, after their writes) and
// therefore writes later. The per-wallet set is unconditional —
// avoiding a repeated aggregate in an IS DISTINCT FROM guard keeps
// the statement shape simple, and rewriting the same balance is
// harmless. Statements run sequentially per the Task 2 chosen push
// mode (no driver-specific transaction branching).
export const recalculateUserWalletBalances = async (db: Db, userId: string): Promise<void> => {
  const userWallets = await db
    .select({ id: wallets.id })
    .from(wallets)
    .where(eq(wallets.userId, userId));

  for (const wallet of userWallets) {
    await db
      .update(wallets)
      .set({
        balance: sql`${wallets.initialBalance} + coalesce((select sum(case when ${transactions.type} = 'income' then ${transactions.amount} when ${transactions.type} = 'expense' then -${transactions.amount} when ${transactions.type} = 'transfer' then -${transactions.amount} else 0 end) from ${transactions} where ${transactions.userId} = ${wallets.userId} and ${transactions.walletId} = ${wallets.id}), 0) + coalesce((select sum(${transactions.amount}) from ${transactions} where ${transactions.userId} = ${wallets.userId} and ${transactions.type} = 'transfer' and ${transactions.targetWalletId} = ${wallets.id}), 0)`
      })
      .where(and(eq(wallets.userId, userId), eq(wallets.id, wallet.id)));
  }
};
