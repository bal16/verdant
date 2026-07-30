import { eq, sql } from "drizzle-orm";
import { Wallets } from "@/db/schema";
import type { CreateTransactionInput } from "@/db/validation";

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
};
