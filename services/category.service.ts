import { db } from "@/db/client";
import { Categories, Transactions } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { ITransaction } from "./transaction.service";

export type ICategory = {
  id: string;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  createdAt: Date;
  transactions?: ITransaction[];
};

export const getCategories = (): ICategory[] => {
  try {
    // return db.select().from(Categories).all();
    const results = db
      .select()
      .from(Categories)
      .leftJoin(Transactions, eq(Categories.id, Transactions.categoryId))
      .groupBy(Categories.id)
      .all();

    return results.map(({ categories, transactions }) => ({
      id: categories.id,
      name: categories.name,
      type: categories.type,
      icon: categories.icon,
      color: categories.color,
      createdAt: categories.createdAt,
      transactions: transactions
        ? [
            {
              id: transactions.id,
              walletId: transactions.walletId,
              categoryId: transactions.categoryId,
              amount: transactions.amount,
              type: transactions.type,
              notes: transactions.notes,
              transactionDate: transactions.transactionDate,
              syncedAt: transactions.syncedAt,
              createdAt: transactions.createdAt,
            },
          ]
        : [],
    }));
  } catch (error) {
    console.error("Error fetching categories:", error);
    throw new Error("Failed to fetch categories");
  }
};
