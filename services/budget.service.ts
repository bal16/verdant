import { createId } from "@paralleldrive/cuid2";
import { and, eq, gte, lte, sum } from "drizzle-orm";
import { db } from "@/db/client";
import { Budgets, Categories, Tombstones, Transactions } from "@/db/schema";
import type { CreateBudgetInput } from "@/db/validation";
import { createLogger } from "@/lib/logger";

const logger = createLogger("BudgetService");

export type IBudget = {
  id: string;
  categoryId: string;
  amount: number;
  totalSpent?: number; // Optional, will be calculated when fetching budgets with spending
  percentage?: number; // Optional, will be calculated when fetching budgets with spending
  isOverBudget?: boolean; // Optional, will be calculated when fetching budgets with spending
  period: "daily" | "weekly" | "monthly";
  startDate: Date;
  endDate: Date;
  createdAt: Date;
  updatedAt: Date;
  categoryName?: string;
  categoryIcon?: string;
  categoryColor?: string;
};

export type { CreateBudgetInput };

export const getBudgets = (): IBudget[] => {
  try {
    const results = db
      .select({
        // Data Aturan Budget
        id: Budgets.id,
        amount: Budgets.amount, // Batas maksimal nominal budget
        period: Budgets.period,
        startDate: Budgets.startDate,
        endDate: Budgets.endDate,
        createdAt: Budgets.createdAt,
        updatedAt: Budgets.updatedAt,

        // Data Kategori (untuk UI)
        categoryId: Categories.id,
        categoryName: Categories.name,
        categoryIcon: Categories.icon,
        categoryColor: Categories.color,

        // Agregasi Total Pengeluaran Aktual
        totalSpent: sum(Transactions.amount),
      })
      .from(Budgets)
      // Join ke Kategori untuk ambil dekorasi UI (Ikon/Warna)
      .leftJoin(Categories, eq(Budgets.categoryId, Categories.id))
      // Join ke Transaksi dengan kondisi berlapis (Kategori sama, Tipe expense, Rentang tanggal pas)
      .leftJoin(
        Transactions,
        and(
          eq(Transactions.categoryId, Budgets.categoryId),
          eq(Transactions.type, "expense"),
          gte(Transactions.transactionDate, Budgets.startDate),
          lte(Transactions.transactionDate, Budgets.endDate),
        ),
      )
      // Kelompokkan berdasarkan ID Budget agar fungsi sum() tidak menyatukan semua baris
      .groupBy(Budgets.id)
      .all();

    // Map hasilnya agar siap dikonsumsi Progress Bar di UI
    return results.map((row) => {
      const budgetAmount = row.amount;
      // SQLite mengembalikan hasil sum() sebagai string atau null, jadi kita cast ke number
      const totalSpent = row.totalSpent ? Number(row.totalSpent) : 0;
      const percentage = budgetAmount > 0 ? (totalSpent / budgetAmount) * 100 : 0;

      return {
        id: row.id,
        period: row.period,
        startDate: row.startDate,
        endDate: row.endDate,
        categoryId: row.categoryId!,
        categoryName: row.categoryName!,
        categoryIcon: row.categoryIcon!,
        categoryColor: row.categoryColor!,
        amount: budgetAmount,
        totalSpent,
        percentage: Math.min(percentage, 100), // Batasi maks 100% untuk UI progress bar
        isOverBudget: totalSpent > budgetAmount,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
  } catch (error) {
    logger.error("Failed to fetch budgets", { err: error, cause: error });
    throw error;
  }
};

export const createBudget = (data: CreateBudgetInput): IBudget => {
  try {
    const id = createId();
    const now = new Date();
    const createdAt = data.createdAt ?? now;
    const updatedAt = now;
    const startDate = data.startDate || now;
    const endDate = data.endDate || now;

    db.insert(Budgets)
      .values({
        id,
        ...data,
        startDate,
        endDate,
        createdAt,
        updatedAt,
      })
      .run();

    return getBudgetById(id);
  } catch (error) {
    logger.error("Failed to create budget", { err: error, cause: error });
    throw new Error("Failed to create budget", { cause: error });
  }
};

export const updateBudget = (id: string, data: Partial<CreateBudgetInput>): IBudget => {
  try {
    db.update(Budgets)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(Budgets.id, id))
      .run();

    const updated = db.select().from(Budgets).where(eq(Budgets.id, id)).get();

    if (!updated) {
      throw new Error(`Budget with id ${id} not found after update`);
    }
    return getBudgetById(id);
  } catch (error) {
    logger.error("Failed to update budget", { err: error, cause: error });
    throw new Error("Failed to update budget", { cause: error });
  }
};

export const deleteBudget = (id: string) => {
  try {
    db.transaction((tx) => {
      tx.delete(Budgets).where(eq(Budgets.id, id)).run();
      tx.insert(Tombstones).values({ id, tableName: "budgets" }).run();
    });
  } catch (error) {
    logger.error("Failed to delete budget", { err: error, cause: error });
    throw new Error("Failed to delete budget", { cause: error });
  }
};

const getBudgetById = (id: string): IBudget => {
  try {
    const result = db
      .select({
        // Data Aturan Budget
        id: Budgets.id,
        amount: Budgets.amount, // Batas maksimal nominal budget
        period: Budgets.period,
        startDate: Budgets.startDate,
        endDate: Budgets.endDate,
        createdAt: Budgets.createdAt,
        updatedAt: Budgets.updatedAt,

        // Data Kategori (untuk UI)
        categoryId: Categories.id,
        categoryName: Categories.name,
        categoryIcon: Categories.icon,
        categoryColor: Categories.color,

        // Agregasi Total Pengeluaran Aktual
        totalSpent: sum(Transactions.amount),
      })
      .from(Budgets)
      .where(eq(Budgets.id, id))
      // Join ke Kategori untuk ambil dekorasi UI (Ikon/Warna)
      .leftJoin(Categories, eq(Budgets.categoryId, Categories.id))
      // Join ke Transaksi dengan kondisi berlapis (Kategori sama, Tipe expense, Rentang tanggal pas)
      .leftJoin(
        Transactions,
        and(
          eq(Transactions.categoryId, Budgets.categoryId),
          eq(Transactions.type, "expense"),
          gte(Transactions.transactionDate, Budgets.startDate),
          lte(Transactions.transactionDate, Budgets.endDate),
        ),
      )
      // Kelompokkan berdasarkan ID Budget agar fungsi sum() tidak menyatukan semua baris
      .groupBy(Budgets.id)
      .all()[0];

    const budgetAmount = result.amount;
    // SQLite mengembalikan hasil sum() sebagai string atau null, jadi kita cast ke number
    const totalSpent = result.totalSpent ? Number(result.totalSpent) : 0;
    const percentage = budgetAmount > 0 ? (totalSpent / budgetAmount) * 100 : 0;
    // Map hasilnya agar siap dikonsumsi Progress Bar di UI
    return {
      id: result.id,
      period: result.period,
      startDate: result.startDate,
      endDate: result.endDate,
      categoryId: result.categoryId!,
      categoryName: result.categoryName!,
      categoryIcon: result.categoryIcon!,
      categoryColor: result.categoryColor!,
      amount: budgetAmount,
      totalSpent,
      percentage: Math.min(percentage, 100), // Batasi maks 100% untuk UI progress bar
      isOverBudget: totalSpent > budgetAmount,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
    };
  } catch (error) {
    logger.error("Failed to fetch budget by ID", { err: error, cause: error });
    throw new Error("Failed to fetch budget", { cause: error });
  }
};
