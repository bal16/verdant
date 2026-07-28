import type { ITransaction } from "@/services/transaction.service";
import { count, eq } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { createId } from "@paralleldrive/cuid2";
import { Transactions, Wallets } from "../schema";
import { defaultCategories } from "./category";
import { defaultWallets } from "./wallet";

type TransactionSeed = Omit<ITransaction, "wallet" | "category">;

export const defaultTransactions: TransactionSeed[] = [
  {
    id: createId(),
    amount: 50_000,
    categoryId: defaultCategories[0].id,
    notes: "Makan siang di restoran",
    type: "expense",
    transactionDate: new Date("2023-08-01T12:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
  },
  {
    id: createId(),
    amount: 20_000,
    categoryId: defaultCategories[1].id,
    notes: "Bensin untuk motor",
    type: "expense",
    transactionDate: new Date("2023-08-02T09:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
  },
  {
    id: createId(),
    amount: 150_000,
    categoryId: defaultCategories[5].id,
    notes: "Gaji bulanan",
    type: "income",
    transactionDate: new Date("2023-08-03T15:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
  },
  {
    id: createId(),
    amount: 75_000,
    categoryId: defaultCategories[2].id,
    notes: "Beli game baru",
    type: "expense",
    transactionDate: new Date("2023-08-04T18:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
  },
];

export const seedTransactions = async (db: ExpoSQLiteDatabase) => {
  const transactionCheck = db
    .select({ value: count() })
    .from(Transactions)
    .all();
  const hasTransactions = transactionCheck[0]?.value > 0;

  if (!hasTransactions) {
    console.log("Seeding default transactions...");
    await db.insert(Transactions).values(defaultTransactions);

    for (const transaction of defaultTransactions) {
      const wallet = db
        .select({
          id: Wallets.id,
          balance: Wallets.balance,
        })
        .from(Wallets)
        .where(eq(Wallets.id, transaction.walletId))
        .limit(1)
        .all()[0];

      if (wallet) {
        const newBalance =
          transaction.type === "income"
            ? wallet.balance + transaction.amount
            : wallet.balance - transaction.amount;

        await db
          .update(Wallets)
          .set({ balance: newBalance })
          .where(eq(Wallets.id, transaction.walletId));
      }
    }
  }
};
