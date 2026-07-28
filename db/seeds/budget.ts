import type { IBudget } from "@/services/budget.service";
import { count } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { createId } from "@paralleldrive/cuid2";
import { Budgets } from "../schema";
import { defaultCategories } from "./category";

type BudgetSeed = Omit<IBudget, "category">;

export const defaultBudgets: BudgetSeed[] = [
  {
    id: createId(),
    categoryId: defaultCategories[0].id, // Makanan & Minuman
    amount: 500_000,
    startDate: new Date("2023-08-01T00:00:00Z"),
    endDate: new Date("2023-08-31T23:59:59Z"),
    createdAt: new Date("2023-08-01T00:00:00Z"),
    period: "monthly",
  },
  {
    id: createId(),
    categoryId: defaultCategories[1].id, // Transportasi
    amount: 200_000,
    startDate: new Date("2023-08-01T00:00:00Z"),
    endDate: new Date("2023-08-31T23:59:59Z"),
    createdAt: new Date("2023-08-01T00:00:00Z"),
    period: "monthly",
  },
  {
    id: createId(),
    categoryId: defaultCategories[3].id, // Tagihan & Pulsa
    amount: 150_000,
    startDate: new Date("2023-08-01T00:00:00Z"),
    endDate: new Date("2023-08-31T23:59:59Z"),
    createdAt: new Date("2023-08-01T00:00:00Z"),
    period: "monthly",
  },
];

export const seedBudgets = async (db: ExpoSQLiteDatabase) => {
  const budgetCheck = db.select({ value: count() }).from(Budgets).all();
  const hasBudgets = budgetCheck[0]?.value > 0;

  if (!hasBudgets) {
    console.log("Seeding default budgets...");
    await db.insert(Budgets).values(defaultBudgets);
  }
};
