import { db } from "@/db/client";
import { Transactions, Wallets } from "@/db/schema";
import type { CreateWalletInput } from "@/db/validation";
import { eq } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { ITransaction } from "./transaction.service";

export type IWallet = {
  id: string;
  name: string;
  type: "cash" | "bank" | "e-wallet";
  icon: string;
  balance: number;
  createdAt: Date;
  updatedAt: Date;

  transactions?: ITransaction[];
};

export type { CreateWalletInput };

export const getWallets = (): IWallet[] => {
  try {
    const rows = db
      .select()
      .from(Wallets)
      .leftJoin(Transactions, eq(Wallets.id, Transactions.walletId))
      .groupBy(Wallets.id)
      .all();

    return rows.map((row) => ({
      id: row.wallets.id,
      name: row.wallets.name,
      type: row.wallets.type,
      icon: row.wallets.icon,
      balance: row.wallets.balance,
      createdAt: row.wallets.createdAt,
      updatedAt: row.wallets.updatedAt,

      transactions: row.transactions
        ? [
            {
              id: row.transactions.id,
              walletId: row.transactions.walletId,
              categoryId: row.transactions.categoryId,
              amount: row.transactions.amount,
              type: row.transactions.type,
              notes: row.transactions.notes,
              transactionDate: row.transactions.transactionDate,
              syncedAt: row.transactions.syncedAt,
              createdAt: row.transactions.createdAt,
            },
          ]
        : [],
    }));
  } catch (error) {
    console.error("Error fetching wallets:", error);
    throw new Error("Failed to fetch wallets");
  }
};

export const createWallet = (data: CreateWalletInput): IWallet => {
  try {
    const id = createId();
    const now = new Date();
    const createdAt = data.createdAt ?? now;
    const updatedAt = data.updatedAt ?? now;

    db.insert(Wallets)
      .values({ id, ...data, createdAt, updatedAt })
      .run();

    return {
      id,
      name: data.name,
      type: data.type ?? "cash",
      icon: data.icon ?? "wallet-outline",
      balance: data.balance,
      createdAt,
      updatedAt,
    };
  } catch (error) {
    console.error("Error creating wallet:", error);
    throw new Error("Failed to create wallet");
  }
};

export const updateWallet = (
  id: string,
  data: Partial<CreateWalletInput>,
): IWallet => {
  try {
    db.update(Wallets).set(data).where(eq(Wallets.id, id)).run();

    const updated = db.select().from(Wallets).where(eq(Wallets.id, id)).get();

    if (!updated) {
      throw new Error(`Wallet with id ${id} not found after update`);
    }
    return updated;
  } catch (error) {
    console.error("Error updating wallet:", error);
    throw new Error("Failed to update wallet");
  }
};
