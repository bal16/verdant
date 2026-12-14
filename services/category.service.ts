import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { Categories, Transactions } from "@/db/schema";
import { createLogger } from "@/lib/logger";
import type { Transaction } from "./transaction.service";

const logger = createLogger("CategoryService");

export type Category = {
  id: string;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
  transactions?: Transaction[];
  totalAmount?: number;
  totalTransactions?: number;
};

export const getCategories = (
  startDate?: Date,
  endDate?: Date,
  type?: "expense" | "income",
): Category[] => {
  try {
    const joinConditions = [
      eq(Categories.id, Transactions.categoryId),
      eq(Transactions.type, Categories.type),
    ];

    if (startDate && endDate) {
      joinConditions.push(
        gte(Transactions.transactionDate, startDate),
        lte(Transactions.transactionDate, endDate),
      );
    }

    const query = db
      .select({
        category: Categories,
        totalAmount: sql<number>`COALESCE(SUM(${Transactions.amount}), 0)`,
        totalTransactions: sql<number>`COUNT(${Transactions.id})`,
      })
      .from(Categories)
      .leftJoin(Transactions, and(...joinConditions))
      .$dynamic();

    if (type) {
      query.where(eq(Categories.type, type));
    }

    const results = query.groupBy(Categories.id).all();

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
    logger.error("Failed to fetch categories", { err: error, cause: error });
    throw new Error("Failed to fetch categories", { cause: error });
  }
};
