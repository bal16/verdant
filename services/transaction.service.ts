import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, gte, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import type { CreateTransactionInput } from "@/db/validation";
import type { ICategory } from "./category.service";
import type { IWallet } from "./wallet.service";

export type ITransaction = {
  id: string;
  walletId: string;
  targetWalletId: string | null;
  categoryId: string | null;
  amount: number;
  type: "income" | "expense" | "transfer";
  notes: string | null;
  transactionDate: Date;
  syncedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
  wallet?: IWallet | null;
  category?: ICategory | null;
};

export type { CreateTransactionInput };

export const getTransactions = (
  limit = 20,
  cursor?: { transactionDate: Date; id: string },
  month?: Date,
  filters?: { walletId?: string; categoryId?: string; type?: "income" | "expense" | "transfer" },
): { data: ITransaction[]; nextCursor: { transactionDate: Date; id: string } | null } => {
  try {
    const conditions = [];

    if (month) {
      const startOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
      const endOfMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);
      conditions.push(
        and(
          gte(Transactions.transactionDate, startOfMonth),
          lte(Transactions.transactionDate, endOfMonth),
        ),
      );
    }

    if (filters?.walletId) {
      conditions.push(
        or(
          eq(Transactions.walletId, filters.walletId),
          eq(Transactions.targetWalletId, filters.walletId),
        ),
      );
    }

    if (filters?.categoryId) {
      conditions.push(eq(Transactions.categoryId, filters.categoryId));
    }

    if (filters?.type) {
      conditions.push(eq(Transactions.type, filters.type));
    }

    if (cursor) {
      conditions.push(
        or(
          lt(Transactions.transactionDate, cursor.transactionDate),
          and(
            eq(Transactions.transactionDate, cursor.transactionDate),
            lt(Transactions.id, cursor.id),
          ),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rawResults = db
      .select({
        id: Transactions.id,
        walletId: Transactions.walletId,
        targetWalletId: Transactions.targetWalletId,
        categoryId: Transactions.categoryId,
        amount: Transactions.amount,
        type: Transactions.type,
        notes: Transactions.notes,
        transactionDate: Transactions.transactionDate,
        syncedAt: Transactions.syncedAt,
        createdAt: Transactions.createdAt,
        updatedAt: Transactions.updatedAt,

        walletIdRel: Wallets.id,
        walletName: Wallets.name,
        walletType: Wallets.type,
        walletIcon: Wallets.icon,
        walletBalance: Wallets.balance,
        walletInitialBalance: Wallets.initialBalance,
        walletCreatedAt: Wallets.createdAt,
        walletUpdatedAt: Wallets.updatedAt,

        categoryIdRel: Categories.id,
        categoryName: Categories.name,
        categoryType: Categories.type,
        categoryIcon: Categories.icon,
        categoryColor: Categories.color,
        categoryCreatedAt: Categories.createdAt,
        categoryUpdatedAt: Categories.updatedAt,
      })
      .from(Transactions)
      .leftJoin(Wallets, eq(Transactions.walletId, Wallets.id))
      .leftJoin(Categories, eq(Transactions.categoryId, Categories.id))
      .where(whereClause)
      .orderBy(desc(Transactions.transactionDate), desc(Transactions.id))
      .limit(limit + 1)
      .all();

    const hasMore = rawResults.length > limit;
    const results = hasMore ? rawResults.slice(0, limit) : rawResults;

    const formattedData = results.map((row) => ({
      id: row.id,
      walletId: row.walletId,
      targetWalletId: row.targetWalletId,
      categoryId: row.categoryId,
      amount: row.amount,
      type: row.type,
      notes: row.notes,
      transactionDate: row.transactionDate,
      syncedAt: row.syncedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,

      wallet: row.walletIdRel
        ? {
            id: row.walletIdRel,
            name: row.walletName!,
            type: row.walletType!,
            balance: row.walletBalance!,
            initialBalance: row.walletInitialBalance!,
            icon: row.walletIcon!,
            createdAt: row.walletCreatedAt!,
            updatedAt: row.walletUpdatedAt!,
          }
        : null,

      category: row.categoryIdRel
        ? {
            id: row.categoryIdRel,
            name: row.categoryName!,
            type: row.categoryType!,
            icon: row.categoryIcon!,
            color: row.categoryColor!,
            createdAt: row.categoryCreatedAt!,
            updatedAt: row.categoryUpdatedAt!,
          }
        : null,
    }));

    let nextCursor = null;
    if (hasMore) {
      const lastItem = formattedData[formattedData.length - 1];
      nextCursor = { transactionDate: lastItem.transactionDate, id: lastItem.id };
    }

    return { data: formattedData, nextCursor };
  } catch (error) {
    console.error("Error fetching transactions:", error);
    throw new Error("Failed to fetch transactions");
  }
};

export const getTransactionsByMonth = (month: Date, walletId?: string): ITransaction[] => {
  try {
    const conditions = [];

    const startOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
    const endOfMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);

    conditions.push(
      and(
        gte(Transactions.transactionDate, startOfMonth),
        lte(Transactions.transactionDate, endOfMonth),
      ),
    );

    if (walletId) {
      conditions.push(
        or(eq(Transactions.walletId, walletId), eq(Transactions.targetWalletId, walletId)),
      );
    }

    const whereClause = and(...conditions);

    const rawResults = db
      .select({
        id: Transactions.id,
        walletId: Transactions.walletId,
        targetWalletId: Transactions.targetWalletId,
        categoryId: Transactions.categoryId,
        amount: Transactions.amount,
        type: Transactions.type,
        notes: Transactions.notes,
        transactionDate: Transactions.transactionDate,
        syncedAt: Transactions.syncedAt,
        createdAt: Transactions.createdAt,
        updatedAt: Transactions.updatedAt,

        walletIdRel: Wallets.id,
        walletName: Wallets.name,
        walletType: Wallets.type,
        walletIcon: Wallets.icon,
        walletBalance: Wallets.balance,
        walletInitialBalance: Wallets.initialBalance,
        walletCreatedAt: Wallets.createdAt,
        walletUpdatedAt: Wallets.updatedAt,

        categoryIdRel: Categories.id,
        categoryName: Categories.name,
        categoryType: Categories.type,
        categoryIcon: Categories.icon,
        categoryColor: Categories.color,
        categoryCreatedAt: Categories.createdAt,
        categoryUpdatedAt: Categories.updatedAt,
      })
      .from(Transactions)
      .leftJoin(Wallets, eq(Transactions.walletId, Wallets.id))
      .leftJoin(Categories, eq(Transactions.categoryId, Categories.id))
      .where(whereClause)
      .orderBy(desc(Transactions.transactionDate), desc(Transactions.id))
      .all();

    return rawResults.map((row) => ({
      id: row.id,
      walletId: row.walletId,
      targetWalletId: row.targetWalletId,
      categoryId: row.categoryId,
      amount: row.amount,
      type: row.type,
      notes: row.notes,
      transactionDate: row.transactionDate,
      syncedAt: row.syncedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,

      wallet: row.walletIdRel
        ? {
            id: row.walletIdRel,
            name: row.walletName!,
            type: row.walletType!,
            balance: row.walletBalance!,
            initialBalance: row.walletInitialBalance!,
            icon: row.walletIcon!,
            createdAt: row.walletCreatedAt!,
            updatedAt: row.walletUpdatedAt!,
          }
        : null,

      category: row.categoryIdRel
        ? {
            id: row.categoryIdRel,
            name: row.categoryName!,
            type: row.categoryType!,
            icon: row.categoryIcon!,
            color: row.categoryColor!,
            createdAt: row.categoryCreatedAt!,
            updatedAt: row.categoryUpdatedAt!,
          }
        : null,
    }));
  } catch (error) {
    console.error("Error fetching transactions by month:", error);
    throw new Error("Failed to fetch transactions by month");
  }
};

export const createTransaction = (data: CreateTransactionInput): ITransaction => {
  try {
    const id = createId();
    const now = new Date();
    const transactionDate = data.transactionDate ?? now;
    const createdAt = data.createdAt ?? now;
    const updatedAt = now;

    db.transaction((tx) => {
      tx.insert(Transactions)
        .values({ id, ...data, transactionDate, createdAt, updatedAt })
        .run();

      if (data.type === "transfer" && data.targetWalletId) {
        tx.update(Wallets)
          .set({ balance: sql`${Wallets.balance} - ${data.amount}` })
          .where(eq(Wallets.id, data.walletId))
          .run();
        tx.update(Wallets)
          .set({ balance: sql`${Wallets.balance} + ${data.amount}` })
          .where(eq(Wallets.id, data.targetWalletId))
          .run();
      } else {
        const addition = data.type === "income" ? data.amount : -data.amount;
        tx.update(Wallets)
          .set({ balance: sql`${Wallets.balance} + ${addition}` })
          .where(eq(Wallets.id, data.walletId))
          .run();
      }
    });

    // db.insert(Transactions)
    //   .values({ id, ...data, transactionDate, createdAt })
    //   .run();

    return getTransactionById(id);
  } catch (error) {
    console.error("Error creating transaction:", error);
    throw new Error("Failed to create transaction");
  }
};

export const updateTransaction = (
  id: string,
  data: Partial<CreateTransactionInput>,
): ITransaction => {
  try {
    const oldTx = getTransactionById(id);

    db.transaction((tx) => {
      tx.update(Transactions)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(Transactions.id, id))
        .run();

      const amountChanged = data.amount !== undefined && data.amount !== oldTx.amount;
      const typeChanged = data.type !== undefined && data.type !== oldTx.type;
      const walletChanged = data.walletId !== undefined && data.walletId !== oldTx.walletId;
      const targetWalletChanged =
        data.targetWalletId !== undefined && data.targetWalletId !== oldTx.targetWalletId;

      if (amountChanged || typeChanged || walletChanged || targetWalletChanged) {
        // Revert old transaction
        if (oldTx.type === "transfer" && oldTx.targetWalletId) {
          tx.update(Wallets)
            .set({ balance: sql`${Wallets.balance} + ${oldTx.amount}` })
            .where(eq(Wallets.id, oldTx.walletId))
            .run();
          tx.update(Wallets)
            .set({ balance: sql`${Wallets.balance} - ${oldTx.amount}` })
            .where(eq(Wallets.id, oldTx.targetWalletId))
            .run();
        } else {
          const oldAddition = oldTx.type === "income" ? oldTx.amount : -oldTx.amount;
          tx.update(Wallets)
            .set({ balance: sql`${Wallets.balance} - ${oldAddition}` })
            .where(eq(Wallets.id, oldTx.walletId))
            .run();
        }

        // Apply new transaction
        const newType = data.type ?? oldTx.type;
        const newAmount = data.amount ?? oldTx.amount;
        const newWalletId = data.walletId ?? oldTx.walletId;

        if (newType === "transfer") {
          const newTargetWalletId = data.targetWalletId ?? oldTx.targetWalletId;
          if (newTargetWalletId) {
            tx.update(Wallets)
              .set({ balance: sql`${Wallets.balance} - ${newAmount}` })
              .where(eq(Wallets.id, newWalletId))
              .run();
            tx.update(Wallets)
              .set({ balance: sql`${Wallets.balance} + ${newAmount}` })
              .where(eq(Wallets.id, newTargetWalletId))
              .run();
          }
        } else {
          const newAddition = newType === "income" ? newAmount : -newAmount;
          tx.update(Wallets)
            .set({ balance: sql`${Wallets.balance} + ${newAddition}` })
            .where(eq(Wallets.id, newWalletId))
            .run();
        }
      }
    });

    return getTransactionById(id);
  } catch (error) {
    console.error("Error updating transaction:", error);
    throw new Error("Failed to update transaction");
  }
};

export const deleteTransaction = (id: ITransaction["id"]) => {
  try {
    const oldTx = getTransactionById(id);

    db.transaction((tx) => {
      tx.delete(Transactions).where(eq(Transactions.id, id)).run();
      tx.insert(Tombstones).values({ id, tableName: "transactions" }).run();

      if (oldTx.type === "transfer" && oldTx.targetWalletId) {
        tx.update(Wallets)
          .set({ balance: sql`${Wallets.balance} + ${oldTx.amount}` })
          .where(eq(Wallets.id, oldTx.walletId))
          .run();
        tx.update(Wallets)
          .set({ balance: sql`${Wallets.balance} - ${oldTx.amount}` })
          .where(eq(Wallets.id, oldTx.targetWalletId))
          .run();
      } else {
        const addition = oldTx.type === "income" ? oldTx.amount : -oldTx.amount;
        tx.update(Wallets)
          .set({ balance: sql`${Wallets.balance} - ${addition}` })
          .where(eq(Wallets.id, oldTx.walletId))
          .run();
      }
    });
  } catch (error) {
    console.error("Error deleting transaction:", error);
    throw new Error("Failed to delete transaction");
  }
};

export const deleteAllTransactions = () => {
  try {
    db.transaction((tx) => {
      const allTxIds = tx.select({ id: Transactions.id }).from(Transactions).all();
      // Delete all records in transactions table
      tx.delete(Transactions).run();

      if (allTxIds.length > 0) {
        tx.insert(Tombstones)
          .values(allTxIds.map((t) => ({ id: t.id, tableName: "transactions" })))
          .run();
      }

      // Reset all wallets' balance to initialBalance
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.initialBalance}` })
        .run();
    });
  } catch (error) {
    console.error("Error deleting all transactions:", error);
    throw new Error("Failed to delete all transactions");
  }
};

const getTransactionById = (id: ITransaction["id"]): ITransaction => {
  try {
    const row = db
      .select({
        id: Transactions.id,
        walletId: Transactions.walletId,
        targetWalletId: Transactions.targetWalletId,
        categoryId: Transactions.categoryId,
        amount: Transactions.amount,
        type: Transactions.type,
        notes: Transactions.notes,
        transactionDate: Transactions.transactionDate,
        syncedAt: Transactions.syncedAt,
        createdAt: Transactions.createdAt,
        updatedAt: Transactions.updatedAt,

        walletIdRel: Wallets.id,
        walletName: Wallets.name,
        walletType: Wallets.type,
        walletIcon: Wallets.icon,
        walletBalance: Wallets.balance,
        walletInitialBalance: Wallets.initialBalance,
        walletCreatedAt: Wallets.createdAt,
        walletUpdatedAt: Wallets.updatedAt,

        categoryIdRel: Categories.id,
        categoryName: Categories.name,
        categoryType: Categories.type,
        categoryIcon: Categories.icon,
        categoryColor: Categories.color,
        categoryCreatedAt: Categories.createdAt,
        categoryUpdatedAt: Categories.updatedAt,
      })
      .from(Transactions)
      .leftJoin(Wallets, eq(Transactions.walletId, Wallets.id))
      .leftJoin(Categories, eq(Transactions.categoryId, Categories.id))
      .where(eq(Transactions.id, id))
      .get();

    if (!row) {
      throw new Error("Failed to fetch created transaction");
    }

    return {
      id: row.id,
      walletId: row.walletId,
      targetWalletId: row.targetWalletId,
      categoryId: row.categoryId,
      amount: row.amount,
      type: row.type,
      notes: row.notes,
      transactionDate: row.transactionDate,
      syncedAt: row.syncedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      wallet: row.walletIdRel
        ? {
            id: row.walletIdRel,
            name: row.walletName!,
            type: row.walletType!,
            balance: row.walletBalance!,
            initialBalance: row.walletInitialBalance!,
            icon: row.walletIcon!,
            createdAt: row.walletCreatedAt!,
            updatedAt: row.walletUpdatedAt!,
          }
        : null,
      category: row.categoryIdRel
        ? {
            id: row.categoryIdRel,
            name: row.categoryName!,
            type: row.categoryType!,
            icon: row.categoryIcon!,
            color: row.categoryColor!,
            createdAt: row.categoryCreatedAt!,
            updatedAt: row.categoryUpdatedAt!,
          }
        : null,
    };
  } catch (error) {
    console.error("Error fetching transaction by id:", error);
    throw new Error("Failed to fetch transaction by id");
  }
};
