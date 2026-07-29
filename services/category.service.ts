import { db } from "@/db/client";
import { Categories, Transactions } from "@/db/schema";
import { eq, sql, and, gte, lte } from "drizzle-orm";
import type { ITransaction } from "./transaction.service";

export type ICategory = {
  id: string;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
  transactions?: ITransaction[];
  totalAmount?: number;
  totalTransactions?: number;
};

export const getCategories = (startDate?: Date, endDate?: Date): ICategory[] => {
  try {
    let joinCondition = eq(Categories.id, Transactions.categoryId);
    
    if (startDate && endDate) {
      joinCondition = and(
        joinCondition,
        gte(Transactions.transactionDate, startDate),
        lte(Transactions.transactionDate, endDate)
      ) as any;
    }

    const results = db
      .select({
        category: Categories,
        totalAmount: sql<number>`COALESCE(SUM(${Transactions.amount}), 0)`,
        totalTransactions: sql<number>`COUNT(${Transactions.id})`,
      })
      .from(Categories)
      .leftJoin(Transactions, joinCondition)
      .groupBy(Categories.id)
      .all();

    return results.map((row) => ({
      id: row.category.id,
      name: row.category.name,
      type: row.category.type,
      icon: row.category.icon,
      color: row.category.color,
      createdAt: row.category.createdAt,
      updatedAt: row.category.updatedAt,
      totalAmount: Number(row.totalAmount),
      totalTransactions: Number(row.totalTransactions),
    }));
  } catch (error) {
    console.error("Error fetching categories:", error);
    throw new Error("Failed to fetch categories");
  }
};
