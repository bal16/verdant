import { createId } from "@paralleldrive/cuid2";
import { count } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { createLogger } from "@/lib/logger";
import type { IBudget } from "@/services/budget.service";
import { Budgets } from "../schema";
import { defaultCategories } from "./category";

const logger = createLogger("SeedBudget");

type BudgetSeed = Omit<IBudget, "category">;

const now = new Date();
const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
const endOfThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

export const defaultBudgets: BudgetSeed[] = [
  {
    id: createId(),
    categoryId: defaultCategories[0].id, // Makanan & Minuman
    amount: 500_000,
    startDate: startOfThisMonth,
    endDate: endOfThisMonth,
    createdAt: now,
    updatedAt: now,
    period: "monthly",
  },
  {
    id: createId(),
    categoryId: defaultCategories[1].id, // Transportasi
    amount: 200_000,
    startDate: startOfThisMonth,
    endDate: endOfThisMonth,
    createdAt: now,
    updatedAt: now,
    period: "monthly",
  },
  {
    id: createId(),
    categoryId: defaultCategories[3].id, // Tagihan & Pulsa
    amount: 150_000,
    startDate: startOfThisMonth,
    endDate: endOfThisMonth,
    createdAt: now,
    updatedAt: now,
    period: "monthly",
  },
];

export const seedBudgets = async (db: ExpoSQLiteDatabase) => {
  const budgetCheck = db.select({ value: count() }).from(Budgets).all();
  const hasBudgets = budgetCheck[0]?.value > 0;

  if (!hasBudgets) {
    logger.info("Seeding default budgets...");
    await db.insert(Budgets).values(defaultBudgets);
  }
};
