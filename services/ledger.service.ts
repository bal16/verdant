import { eq, sql } from "drizzle-orm";
import { Transactions, Wallets } from "@/db/schema";

export interface MovementData {
  type: "income" | "expense" | "transfer";
  amount: number;
  walletId: string;
  targetWalletId?: string | null;
}

export const LedgerService = {
  /**
   * Applies a financial movement to the wallets involved.
   * Modifies the balance of the source (and target, if transfer) wallets.
   * Must be called within a Drizzle transaction `tx`.
   */
  applyMovement(tx: any, data: MovementData) {
    if (data.type === "transfer" && data.targetWalletId) {
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} - ${data.amount}` })
        .where(eq(Wallets.id, data.walletId))
        .run();
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} + ${data.amount}` })
        .where(eq(Wallets.id, data.targetWalletId))
        .run();
    } else {
      const addition = data.type === "income" ? data.amount : -data.amount;
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} + ${addition}` })
        .where(eq(Wallets.id, data.walletId))
        .run();
    }
  },

  /**
   * Reverts a financial movement from the wallets involved.
   * Useful when deleting a transaction or before applying an updated transaction.
   * Must be called within a Drizzle transaction `tx`.
   */
  revertMovement(tx: any, data: MovementData) {
    if (data.type === "transfer" && data.targetWalletId) {
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} + ${data.amount}` })
        .where(eq(Wallets.id, data.walletId))
        .run();
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} - ${data.amount}` })
        .where(eq(Wallets.id, data.targetWalletId))
        .run();
    } else {
      const addition = data.type === "income" ? data.amount : -data.amount;
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} - ${addition}` })
        .where(eq(Wallets.id, data.walletId))
        .run();
    }
  },

  /**
   * Resets all wallet balances to their initial state.
   * Useful when clearing all transactions.
   * Must be called within a Drizzle transaction `tx`.
   */
  resetAllBalances(tx: any) {
    tx.update(Wallets)
      .set({ balance: sql`${Wallets.initialBalance}` })
      .run();
  },

  /**
   * Deterministically recalculates every wallet's balance from
   * `initialBalance + SUM(income) - SUM(expense) + SUM(transfer_in) - SUM(transfer_out)`.
   * Must be called within a Drizzle transaction `tx` (e.g., after True Sync merge).
   */
  recalculateAllWalletBalances(tx: any) {
    const wallets = tx.select().from(Wallets).all();
    const transactions = tx.select().from(Transactions).all();

    const balanceByWalletId = new Map<string, number>();
    for (const wallet of wallets) {
      balanceByWalletId.set(wallet.id, wallet.initialBalance);
    }

    for (const txn of transactions) {
      if (txn.type === "income") {
        const current = balanceByWalletId.get(txn.walletId);
        if (current !== undefined) {
          balanceByWalletId.set(txn.walletId, current + txn.amount);
        }
      } else if (txn.type === "expense") {
        const current = balanceByWalletId.get(txn.walletId);
        if (current !== undefined) {
          balanceByWalletId.set(txn.walletId, current - txn.amount);
        }
      } else if (txn.type === "transfer") {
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

    for (const wallet of wallets) {
      const computedBalance = balanceByWalletId.get(wallet.id) ?? wallet.initialBalance;
      if (computedBalance !== wallet.balance) {
        tx.update(Wallets).set({ balance: computedBalance }).where(eq(Wallets.id, wallet.id)).run();
      }
    }
  },
};
