import { createId } from "@paralleldrive/cuid2";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { Categories, Tombstones, Transactions } from "@/db/schema";
import type { CreateCategoryInput } from "@/db/validation";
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

export type { CreateCategoryInput };

export const createCategory = (data: CreateCategoryInput): Category => {
  try {
    const id = createId();
    const now = new Date();
    const createdAt = data.createdAt ?? now;
    const updatedAt = data.updatedAt ?? now;

    db.insert(Categories)
      .values({ id, ...data, createdAt, updatedAt })
      .run();

    return {
      id,
      name: data.name,
      type: data.type,
      icon: data.icon,
      color: data.color,
      createdAt,
      updatedAt,
    };
  } catch (error) {
    logger.error("Failed to create category", { err: error, cause: error });
    throw new Error("Failed to create category", { cause: error });
  }
};

export const updateCategory = (id: string, data: Partial<CreateCategoryInput>): Category => {
  try {
    db.update(Categories)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(Categories.id, id))
      .run();

    const updated = db.select().from(Categories).where(eq(Categories.id, id)).get();

    if (!updated) {
      throw new Error(`Category with id ${id} not found after update`);
    }
    return updated;
  } catch (error) {
    logger.error("Failed to update category", { err: error, cause: error });
    throw new Error("Failed to update category", { cause: error });
  }
};

export const deleteCategory = (id: string): void => {
  try {
    const existingTransactions = db
      .select()
      .from(Transactions)
      .where(eq(Transactions.categoryId, id))
      .limit(1)
      .all();

    if (existingTransactions.length > 0) {
      throw new Error("Cannot delete category because it has associated transactions.");
    }

    db.transaction((tx) => {
      tx.delete(Categories).where(eq(Categories.id, id)).run();
      tx.insert(Tombstones).values({ id, tableName: "categories" }).run();
    });
  } catch (error) {
    logger.error("Failed to delete category", { err: error, cause: error });
    throw error;
  }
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
