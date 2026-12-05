import { createId } from "@paralleldrive/cuid2";
import { eq, or } from "drizzle-orm";
import { db } from "@/db/client";
import { Tombstones, Transactions, Wallets } from "@/db/schema";
import type { CreateWalletInput } from "@/db/validation";
import { createLogger } from "@/lib/logger";
import type { ITransaction } from "./transaction.service";

const logger = createLogger("WalletService");

export type IWallet = {
  id: string;
  name: string;
  type: "cash" | "bank" | "e-wallet";
  icon: string;
  balance: number;
  initialBalance: number;
  createdAt: Date;
  updatedAt: Date;

  transactions?: ITransaction[];
};

export type { CreateWalletInput };

export const getWallets = (): IWallet[] => {
  try {
    const rows = db.select().from(Wallets).all();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      icon: row.icon,
      balance: row.balance,
      initialBalance: row.initialBalance,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      transactions: [],
    }));
  } catch (error) {
    logger.error("Failed to fetch wallets", { err: error, cause: error });
    throw new Error("Failed to fetch wallets", { cause: error });
  }
};

export const deleteWallet = (id: string): void => {
  try {
    const existingTransactions = db
      .select()
      .from(Transactions)
      .where(or(eq(Transactions.walletId, id), eq(Transactions.targetWalletId, id)))
      .limit(1)
      .all();

    if (existingTransactions.length > 0) {
      throw new Error("Cannot delete wallet because it has associated transactions.");
    }

    db.transaction((tx) => {
      tx.delete(Wallets).where(eq(Wallets.id, id)).run();
      tx.insert(Tombstones).values({ id, tableName: "wallets" }).run();
    });
  } catch (error) {
    logger.error("Failed to delete wallet", { err: error, cause: error });
    throw error;
  }
};

export const createWallet = (data: CreateWalletInput): IWallet => {
  try {
    const id = createId();
    const now = new Date();
    const createdAt = data.createdAt ?? now;
    const updatedAt = data.updatedAt ?? now;
    const initialBalance = data.balance; // initialBalance is set to the creation balance

    db.insert(Wallets)
      .values({ id, ...data, initialBalance, createdAt, updatedAt })
      .run();

    return {
      id,
      name: data.name,
      type: data.type ?? "cash",
      icon: data.icon ?? "wallet-outline",
      balance: data.balance,
      initialBalance,
      createdAt,
      updatedAt,
    };
  } catch (error) {
    logger.error("Failed to create wallet", { err: error, cause: error });
    throw new Error("Failed to create wallet", { cause: error });
  }
};

export const updateWallet = (id: string, data: Partial<CreateWalletInput>): IWallet => {
  try {
    db.update(Wallets)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(Wallets.id, id))
      .run();

    const updated = db.select().from(Wallets).where(eq(Wallets.id, id)).get();

    if (!updated) {
      throw new Error(`Wallet with id ${id} not found after update`);
    }
    return updated;
  } catch (error) {
    logger.error("Failed to update wallet", { err: error, cause: error });
    throw new Error("Failed to update wallet", { cause: error });
  }
};
