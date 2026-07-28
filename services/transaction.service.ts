import { db } from "@/db/client";
import { Categories, Transactions, Wallets } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "expo-crypto";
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

export type createTransactionDTO = {
  walletId: ITransaction["walletId"];
  categoryId: ITransaction["categoryId"];
  amount: ITransaction["amount"];
  type: ITransaction["type"];
  notes?: ITransaction["notes"];
  transactionDate: ITransaction["transactionDate"];
  syncedAt?: ITransaction["syncedAt"];
  createdAt?: ITransaction["createdAt"];
};

export const getTransactions = (): ITransaction[] => {
  try {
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
      .all();

    return rawResults.map((row) => ({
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
  } catch (error) {
    console.error("Error fetching transactions:", error);
    throw new Error("Failed to fetch transactions");
  }
};

export const createTransaction = (data: createTransactionDTO): ITransaction => {
  try {
    const id = randomUUID();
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
  data: Partial<createTransactionDTO>,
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
