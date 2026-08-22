import { createId } from "@paralleldrive/cuid2";
import { count, eq } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { createLogger } from "@/lib/logger";
import type { ITransaction } from "@/services/transaction.service";
import { Transactions, Wallets } from "../schema";
import { defaultCategories } from "./category";
import { defaultWallets } from "./wallet";

const logger = createLogger("SeedTransaction");

type TransactionSeed = Omit<ITransaction, "wallet" | "category">;

export const defaultTransactions: TransactionSeed[] = [
  // --- MEI 2026 ---
  {
    id: createId(),
    amount: 15_000_000,
    categoryId: defaultCategories[5].id, // Salary
    notes: "May Salary",
    type: "income",
    transactionDate: new Date("2026-05-25T09:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id, // Bank
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 300_000,
    categoryId: defaultCategories[3].id, // Bills
    notes: "Electricity Bill",
    type: "expense",
    transactionDate: new Date("2026-05-28T10:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 150_000,
    categoryId: defaultCategories[0].id, // Food
    notes: "Groceries",
    type: "expense",
    transactionDate: new Date("2026-05-29T16:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id, // Cash
    targetWalletId: null,
  },

  // --- JUNI 2026 ---
  {
    id: createId(),
    amount: 15_000_000,
    categoryId: defaultCategories[5].id, // Salary
    notes: "June Salary",
    type: "income",
    transactionDate: new Date("2026-06-25T09:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 500_000,
    categoryId: defaultCategories[6].id, // Investment
    notes: "Stock Dividends",
    type: "income",
    transactionDate: new Date("2026-06-15T14:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 250_000,
    categoryId: defaultCategories[1].id, // Transport
    notes: "Monthly Train Pass",
    type: "expense",
    transactionDate: new Date("2026-06-01T07:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[2].id, // E-Wallet
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 120_000,
    categoryId: defaultCategories[2].id, // Entertainment
    notes: "Movie Tickets",
    type: "expense",
    transactionDate: new Date("2026-06-10T19:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[2].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 800_000,
    categoryId: defaultCategories[4].id, // Shopping
    notes: "New Shoes",
    type: "expense",
    transactionDate: new Date("2026-06-20T15:45:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },

  // --- JULI 2026 (Bulan Berjalan) ---
  {
    id: createId(),
    amount: 15_000_000,
    categoryId: defaultCategories[5].id, // Salary
    notes: "July Salary",
    type: "income",
    transactionDate: new Date("2026-07-25T09:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 350_000,
    categoryId: defaultCategories[3].id, // Bills
    notes: "Internet Bill",
    type: "expense",
    transactionDate: new Date("2026-07-26T08:15:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 50_000,
    categoryId: defaultCategories[0].id, // Food
    notes: "Lunch with friends",
    type: "expense",
    transactionDate: new Date("2026-07-26T12:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 150_000,
    categoryId: defaultCategories[1].id, // Transport
    notes: "Gasoline",
    type: "expense",
    transactionDate: new Date("2026-07-27T09:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 25_000,
    categoryId: defaultCategories[0].id, // Food
    notes: "Morning Coffee",
    type: "expense",
    transactionDate: new Date("2026-07-28T07:45:00Z"),
    syncedAt: null,
    walletId: defaultWallets[2].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 200_000,
    categoryId: defaultCategories[0].id, // Food
    notes: "Dinner Date",
    type: "expense",
    transactionDate: new Date("2026-07-28T19:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 450_000,
    categoryId: defaultCategories[4].id, // Shopping
    notes: "Office Supplies",
    type: "expense",
    transactionDate: new Date("2026-07-29T10:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[1].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 75_000,
    categoryId: defaultCategories[2].id, // Entertainment
    notes: "Buy new video game",
    type: "expense",
    transactionDate: new Date("2026-07-29T18:30:00Z"),
    syncedAt: null,
    walletId: defaultWallets[2].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 35_000,
    categoryId: defaultCategories[1].id, // Transport
    notes: "Taxi to mall",
    type: "expense",
    transactionDate: new Date("2026-07-29T19:15:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
    targetWalletId: null,
  },
  {
    id: createId(),
    amount: 100_000,
    categoryId: defaultCategories[7].id, // Others
    notes: "Lost bet",
    type: "expense",
    transactionDate: new Date("2026-07-29T21:00:00Z"),
    syncedAt: null,
    walletId: defaultWallets[0].id,
    targetWalletId: null,
  },
];

export const seedTransactions = async (db: ExpoSQLiteDatabase) => {
  const transactionCheck = db.select({ value: count() }).from(Transactions).all();
  const hasTransactions = transactionCheck[0]?.value > 0;

  if (!hasTransactions) {
    logger.info("Seeding default transactions...");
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
