import { createId } from "@paralleldrive/cuid2";
import { count } from "drizzle-orm";
import { db } from "@/db/client";
import { Budgets, Categories, Transactions, Wallets } from "@/db/schema";
import { convertDisplayToIdr } from "@/lib/currency-utils";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import { recalculateAllWalletBalances } from "@/services/ledger.service";
import type { Currency, Language } from "@/store/useSettingsStore";

const logger = createLogger("OnboardingService");

export type OnboardingWalletType = "cash" | "bank" | "e-wallet";

export interface OnboardingWallet {
  tempId: string;
  presetKey?: "cash" | "bank" | "e-wallet";
  name: string;
  type: OnboardingWalletType;
  icon: string;
  /** Initial balance expressed in the active Step 1 displayCurrency */
  balanceDisplay: number;
}

export interface OnboardingCategory {
  tempId: string;
  presetKey?:
    | "food"
    | "transport"
    | "entertainment"
    | "bills"
    | "shopping"
    | "salary"
    | "investment"
    | "others";
  name: string;
  type: "expense" | "income";
  icon: string;
  color: string;
}

export const getDefaultOnboardingWallets = (language: Language): OnboardingWallet[] => [
  {
    tempId: "preset-wallet-cash",
    presetKey: "cash",
    name: language === "id" ? "Uang Tunai" : "Cash",
    type: "cash",
    icon: "wallet-outline",
    balanceDisplay: 0,
  },
  {
    tempId: "preset-wallet-bank",
    presetKey: "bank",
    name: language === "id" ? "Rekening Bank" : "Bank Account",
    type: "bank",
    icon: "card-outline",
    balanceDisplay: 0,
  },
  {
    tempId: "preset-wallet-ewallet",
    presetKey: "e-wallet",
    name: "E-Wallet",
    type: "e-wallet",
    icon: "phone-portrait-outline",
    balanceDisplay: 0,
  },
];

export const getDefaultOnboardingCategories = (language: Language): OnboardingCategory[] => [
  {
    tempId: "preset-cat-food",
    presetKey: "food",
    name: language === "id" ? "Makanan & Minuman" : "Food & Drinks",
    type: "expense",
    icon: "fast-food-outline",
    color: "#EF4444",
  },
  {
    tempId: "preset-cat-transport",
    presetKey: "transport",
    name: language === "id" ? "Transportasi" : "Transportation",
    type: "expense",
    icon: "car-outline",
    color: "#3B82F6",
  },
  {
    tempId: "preset-cat-entertainment",
    presetKey: "entertainment",
    name: language === "id" ? "Hiburan & Gaming" : "Entertainment",
    type: "expense",
    icon: "game-controller-outline",
    color: "#10B981",
  },
  {
    tempId: "preset-cat-bills",
    presetKey: "bills",
    name: language === "id" ? "Tagihan & Pulsa" : "Bills & Utilities",
    type: "expense",
    icon: "receipt-outline",
    color: "#F59E0B",
  },
  {
    tempId: "preset-cat-shopping",
    presetKey: "shopping",
    name: language === "id" ? "Belanja Harian" : "Shopping",
    type: "expense",
    icon: "cart-outline",
    color: "#8B5CF6",
  },
  {
    tempId: "preset-cat-salary",
    presetKey: "salary",
    name: language === "id" ? "Gaji & Komisi" : "Salary & Commissions",
    type: "income",
    icon: "cash-outline",
    color: "#22C55E",
  },
  {
    tempId: "preset-cat-investment",
    presetKey: "investment",
    name: language === "id" ? "Investasi" : "Investment",
    type: "income",
    icon: "trending-up-outline",
    color: "#EC4899",
  },
  {
    tempId: "preset-cat-others",
    presetKey: "others",
    name: language === "id" ? "Lain-lain" : "Others",
    type: "income",
    icon: "ellipsis-horizontal-circle-outline",
    color: "#6B7280",
  },
];

export const hasExistingWalletsInDb = (): boolean => {
  try {
    const result = db.select({ value: count() }).from(Wallets).all();
    return (result[0]?.value ?? 0) > 0;
  } catch (error) {
    logger.warn("Failed to check existing wallets in DB", { err: error, cause: error });
    return false;
  }
};

export interface CompleteOnboardingParams {
  wallets: OnboardingWallet[];
  categories: OnboardingCategory[];
  displayCurrency: Currency;
  exchangeRate: number;
  includeDemoData: boolean;
  language: Language;
}

const daysAgo = (days: number): Date => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
};

/**
 * Atomically inserts user-configured wallets, categories, and optional demo data
 * (dynamically mapped onto the inserted wallet & category IDs) in a single SQLite transaction.
 */
export const completeOnboardingSetup = ({
  wallets,
  categories,
  displayCurrency,
  exchangeRate,
  includeDemoData,
  language,
}: CompleteOnboardingParams): void => {
  if (wallets.length === 0) {
    throw new Error("At least 1 wallet is required");
  }
  const hasExpense = categories.some((c) => c.type === "expense");
  const hasIncome = categories.some((c) => c.type === "income");
  if (!hasExpense || !hasIncome) {
    throw new Error("At least 1 expense and 1 income category are required");
  }

  const now = new Date();

  db.transaction((tx) => {
    // Idempotency guard: if wallets already exist, skip re-inserting duplicate data
    const existingWalletsCount = tx.select({ value: count() }).from(Wallets).all()[0]?.value ?? 0;
    if (existingWalletsCount > 0) {
      logger.info("Existing wallets found during onboarding finalization; skipping duplicate seed");
      return;
    }

    const insertedWallets = wallets.map((w) => {
      const idrBalance = convertDisplayToIdr(w.balanceDisplay, displayCurrency, exchangeRate);
      return {
        id: createId(),
        presetKey: w.presetKey,
        name: w.name.trim(),
        type: w.type,
        icon: w.icon,
        balance: idrBalance,
        initialBalance: idrBalance,
        createdAt: now,
        updatedAt: now,
      };
    });

    tx.insert(Wallets)
      .values(insertedWallets.map(({ presetKey: _presetKey, ...row }) => row))
      .run();

    const insertedCategories = categories.map((c) => ({
      id: createId(),
      presetKey: c.presetKey,
      name: c.name.trim(),
      type: c.type,
      icon: c.icon,
      color: c.color,
      createdAt: now,
      updatedAt: now,
    }));

    tx.insert(Categories)
      .values(insertedCategories.map(({ presetKey: _presetKey, ...row }) => row))
      .run();

    if (includeDemoData) {
      const pickWallet = (preferredType: OnboardingWalletType): string => {
        const match = insertedWallets.find((w) => w.type === preferredType);
        return (match ?? insertedWallets[0]).id;
      };

      const expenseCategories = insertedCategories.filter((c) => c.type === "expense");
      const incomeCategories = insertedCategories.filter((c) => c.type === "income");

      const pickExpenseCat = (
        preferredKey: OnboardingCategory["presetKey"],
        fallbackIdx = 0,
      ): string => {
        const match = expenseCategories.find((c) => c.presetKey === preferredKey);
        return (match ?? expenseCategories[fallbackIdx % expenseCategories.length]).id;
      };

      const pickIncomeCat = (
        preferredKey: OnboardingCategory["presetKey"],
        fallbackIdx = 0,
      ): string => {
        const match = incomeCategories.find((c) => c.presetKey === preferredKey);
        return (match ?? incomeCategories[fallbackIdx % incomeCategories.length]).id;
      };

      const isId = language === "id";

      // 18 demo transactions dynamically mapped to user's configured wallets & categories
      const demoTransactions = [
        // Current month
        {
          amount: 12_000_000,
          type: "income" as const,
          categoryId: pickIncomeCat("salary", 0),
          walletId: pickWallet("bank"),
          notes: isId ? "Gaji Bulanan" : "Monthly Salary",
          transactionDate: daysAgo(12),
        },
        {
          amount: 350_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("bills", 3),
          walletId: pickWallet("bank"),
          notes: isId ? "Tagihan Internet" : "Internet Bill",
          transactionDate: daysAgo(10),
        },
        {
          amount: 65_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("food", 0),
          walletId: pickWallet("cash"),
          notes: isId ? "Makan Siang" : "Lunch with friends",
          transactionDate: daysAgo(8),
        },
        {
          amount: 150_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("transport", 1),
          walletId: pickWallet("cash"),
          notes: isId ? "Isi Bensin" : "Gasoline",
          transactionDate: daysAgo(6),
        },
        {
          amount: 32_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("food", 0),
          walletId: pickWallet("e-wallet"),
          notes: isId ? "Kopi Pagi" : "Morning Coffee",
          transactionDate: daysAgo(4),
        },
        {
          amount: 210_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("food", 0),
          walletId: pickWallet("bank"),
          notes: isId ? "Makan Malam" : "Dinner Out",
          transactionDate: daysAgo(3),
        },
        {
          amount: 450_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("shopping", 4),
          walletId: pickWallet("bank"),
          notes: isId ? "Kebutuhan Harian" : "Daily Supplies",
          transactionDate: daysAgo(2),
        },
        {
          amount: 85_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("entertainment", 2),
          walletId: pickWallet("e-wallet"),
          notes: isId ? "Langganan Streaming" : "Streaming Subscription",
          transactionDate: daysAgo(1),
        },
        {
          amount: 40_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("transport", 1),
          walletId: pickWallet("e-wallet"),
          notes: isId ? "Ojek Online" : "Ride Share",
          transactionDate: daysAgo(1),
        },
        {
          amount: 55_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("food", 0),
          walletId: pickWallet("cash"),
          notes: isId ? "Sarapan & Kopi" : "Breakfast & Coffee",
          transactionDate: daysAgo(0),
        },
        // Previous month
        {
          amount: 12_000_000,
          type: "income" as const,
          categoryId: pickIncomeCat("salary", 0),
          walletId: pickWallet("bank"),
          notes: isId ? "Gaji Bulan Lalu" : "Last Month Salary",
          transactionDate: daysAgo(42),
        },
        {
          amount: 500_000,
          type: "income" as const,
          categoryId: pickIncomeCat("investment", 1),
          walletId: pickWallet("bank"),
          notes: isId ? "Dividen Investasi" : "Investment Dividends",
          transactionDate: daysAgo(38),
        },
        {
          amount: 250_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("transport", 1),
          walletId: pickWallet("e-wallet"),
          notes: isId ? "Kartu Commuter" : "Monthly Transit Pass",
          transactionDate: daysAgo(35),
        },
        {
          amount: 120_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("entertainment", 2),
          walletId: pickWallet("e-wallet"),
          notes: isId ? "Tiket Bioskop" : "Movie Tickets",
          transactionDate: daysAgo(32),
        },
        {
          amount: 750_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("shopping", 4),
          walletId: pickWallet("bank"),
          notes: isId ? "Sepatu Baru" : "New Shoes",
          transactionDate: daysAgo(30),
        },
        // 2 months ago
        {
          amount: 12_000_000,
          type: "income" as const,
          categoryId: pickIncomeCat("salary", 0),
          walletId: pickWallet("bank"),
          notes: isId ? "Gaji 2 Bulan Lalu" : "Salary (2 Months Ago)",
          transactionDate: daysAgo(72),
        },
        {
          amount: 300_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("bills", 3),
          walletId: pickWallet("bank"),
          notes: isId ? "Tagihan Listrik" : "Electricity Bill",
          transactionDate: daysAgo(68),
        },
        {
          amount: 180_000,
          type: "expense" as const,
          categoryId: pickExpenseCat("food", 0),
          walletId: pickWallet("cash"),
          notes: isId ? "Belanja Bahan Makanan" : "Groceries",
          transactionDate: daysAgo(65),
        },
      ];

      tx.insert(Transactions)
        .values(
          demoTransactions.map((item) => ({
            id: createId(),
            ...item,
            targetWalletId: null,
            syncedAt: null,
            createdAt: now,
            updatedAt: now,
          })),
        )
        .run();

      // 3 monthly budgets on distinct available expense categories (up to 3)
      const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

      const budgetTemplates: { key: OnboardingCategory["presetKey"]; amount: number }[] = [
        { key: "food", amount: 1_500_000 },
        { key: "transport", amount: 500_000 },
        { key: "bills", amount: 600_000 },
      ];

      const usedBudgetCategoryIds = new Set<string>();
      const demoBudgets: {
        id: string;
        categoryId: string;
        amount: number;
        period: "monthly";
        startDate: Date;
        endDate: Date;
        createdAt: Date;
        updatedAt: Date;
      }[] = [];

      for (let i = 0; i < budgetTemplates.length; i++) {
        const tpl = budgetTemplates[i];
        const candidate =
          expenseCategories.find(
            (c) => c.presetKey === tpl.key && !usedBudgetCategoryIds.has(c.id),
          ) ?? expenseCategories.find((c) => !usedBudgetCategoryIds.has(c.id));
        if (!candidate) break;
        usedBudgetCategoryIds.add(candidate.id);
        demoBudgets.push({
          id: createId(),
          categoryId: candidate.id,
          amount: tpl.amount,
          period: "monthly",
          startDate: startOfThisMonth,
          endDate: endOfThisMonth,
          createdAt: now,
          updatedAt: now,
        });
      }

      if (demoBudgets.length > 0) {
        tx.insert(Budgets).values(demoBudgets).run();
      }

      // Recalculate all wallet balances atomically on top of user's initial balances
      recalculateAllWalletBalances(tx);
    }
  });

  EventBus.emit("sync:completed");
};
