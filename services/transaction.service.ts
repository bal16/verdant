import { db } from "@/db/client";
import { Categories, Transactions, Wallets } from "@/db/schema";
import type { CreateTransactionInput } from "@/db/validation";
import { eq, sql, desc, lt, or, and } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import type { ICategory } from "./category.service";
import type { IWallet } from "./wallet.service";

export type ITransaction = {
  id: string;
  walletId: string;
  categoryId: string;
  amount: number;
  type: "income" | "expense";
  notes: string | null;
  transactionDate: Date;
  syncedAt: Date | null;
  createdAt?: Date;
  wallet?: IWallet | null;
  category?: ICategory | null;
};

export type { CreateTransactionInput };

export const getTransactions = (
  limit = 20,
  cursor?: { transactionDate: Date; id: string }
): { data: ITransaction[]; nextCursor: { transactionDate: Date; id: string } | null } => {
  try {
    let whereClause = undefined;
    
    if (cursor) {
      whereClause = or(
        lt(Transactions.transactionDate, cursor.transactionDate),
        and(
          eq(Transactions.transactionDate, cursor.transactionDate),
          lt(Transactions.id, cursor.id)
        )
      );
    }

    const rawResults = db
      .select({
        id: Transactions.id,
        walletId: Transactions.walletId,
        categoryId: Transactions.categoryId,
        amount: Transactions.amount,
        type: Transactions.type,
        notes: Transactions.notes,
        transactionDate: Transactions.transactionDate,
        syncedAt: Transactions.syncedAt,
        createdAt: Transactions.createdAt,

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
      categoryId: row.categoryId,
      amount: row.amount,
      type: row.type,
      notes: row.notes,
      transactionDate: row.transactionDate,
      syncedAt: row.syncedAt,
      createdAt: row.createdAt,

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

export const createTransaction = (data: CreateTransactionInput): ITransaction => {
  try {
    const id = createId();
    const now = new Date();
    const transactionDate = data.transactionDate ?? now;
    const createdAt = data.createdAt ?? now;

    db.transaction((tx) => {
      tx.insert(Transactions)
        .values({ id, ...data, transactionDate, createdAt })
        .run();

      const addition = data.type === "income" ? data.amount : -data.amount;

      tx.update(Wallets)
        .set({
          balance: sql`${Wallets.balance} + ${addition}`,
        })
        .where(eq(Wallets.id, data.walletId))
        .run();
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
      tx.update(Transactions).set(data).where(eq(Transactions.id, id)).run();

      const amountChanged = data.amount !== undefined && data.amount !== oldTx.amount;
      const typeChanged = data.type !== undefined && data.type !== oldTx.type;
      const walletChanged = data.walletId !== undefined && data.walletId !== oldTx.walletId;

      if (amountChanged || typeChanged || walletChanged) {
        const oldAddition = oldTx.type === "income" ? oldTx.amount : -oldTx.amount;
        
        const newType = data.type ?? oldTx.type;
        const newAmount = data.amount ?? oldTx.amount;
        const newWalletId = data.walletId ?? oldTx.walletId;
        const newAddition = newType === "income" ? newAmount : -newAmount;

        if (oldTx.walletId === newWalletId) {
          const netAddition = newAddition - oldAddition;
          tx.update(Wallets)
            .set({ balance: sql`${Wallets.balance} + ${netAddition}` })
            .where(eq(Wallets.id, oldTx.walletId))
            .run();
        } else {
          tx.update(Wallets)
            .set({ balance: sql`${Wallets.balance} - ${oldAddition}` })
            .where(eq(Wallets.id, oldTx.walletId))
            .run();
          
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

      const addition = oldTx.type === "income" ? oldTx.amount : -oldTx.amount;
      tx.update(Wallets)
        .set({ balance: sql`${Wallets.balance} - ${addition}` })
        .where(eq(Wallets.id, oldTx.walletId))
        .run();
    });
  } catch (error) {
    console.error("Error deleting transaction:", error);
    throw new Error("Failed to delete transaction");
  }
};

export const deleteAllTransactions = () => {
  try {
    db.transaction((tx) => {
      // Delete all records in transactions table
      tx.delete(Transactions).run();
      
      // Reset all wallets' balance to initialBalance
      tx.update(Wallets).set({ balance: sql`${Wallets.initialBalance}` }).run();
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
        categoryId: Transactions.categoryId,
        amount: Transactions.amount,
        type: Transactions.type,
        notes: Transactions.notes,
        transactionDate: Transactions.transactionDate,
        syncedAt: Transactions.syncedAt,
        createdAt: Transactions.createdAt,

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
      categoryId: row.categoryId,
      amount: row.amount,
      type: row.type,
      notes: row.notes,
      transactionDate: row.transactionDate,
      syncedAt: row.syncedAt,
      createdAt: row.createdAt,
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
          }
        : null,
    };
  } catch (error) {
    console.error("Error fetching transaction by id:", error);
    throw new Error("Failed to fetch transaction by id");
  }
};
