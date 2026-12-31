import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, gte, lt, lte, or } from "drizzle-orm";
import { db } from "@/db/client";
import { Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import type { CreateTransactionInput } from "@/db/validation";
import { createLogger } from "@/lib/logger";
import {
  type DuplicateCandidate,
  type DuplicateMatch,
  findPossibleDuplicateTransactions as matchPossibleDuplicateTransactions,
} from "@/lib/notification-duplicate";
import type { Category } from "./category.service";
import {
  applyLedgerMovement,
  resetAllLedgerBalances,
  revertLedgerMovement,
} from "./ledger.service";
import type { Wallet } from "./wallet.service";

const logger = createLogger("TransactionService");

export type Transaction = {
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
  wallet?: Wallet | null;
  category?: Category | null;
};

export type { CreateTransactionInput };

export const getTransactions = (
  limit = 20,
  cursor?: { transactionDate: Date; id: string },
  month?: Date,
  filters?: {
    walletId?: string;
    categoryId?: string;
    type?: "income" | "expense" | "transfer";
    dateFrom?: Date;
    dateTo?: Date;
  },
): { data: Transaction[]; nextCursor: { transactionDate: Date; id: string } | null } => {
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

    if (filters?.dateFrom) {
      const startOfDay = new Date(
        filters.dateFrom.getFullYear(),
        filters.dateFrom.getMonth(),
        filters.dateFrom.getDate(),
      );
      conditions.push(gte(Transactions.transactionDate, startOfDay));
    }

    if (filters?.dateTo) {
      const endOfDay = new Date(
        filters.dateTo.getFullYear(),
        filters.dateTo.getMonth(),
        filters.dateTo.getDate(),
        23,
        59,
        59,
        999,
      );
      conditions.push(lte(Transactions.transactionDate, endOfDay));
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
    logger.error("Failed to fetch transactions", { err: error, cause: error });
    throw new Error("Failed to fetch transactions", { cause: error });
  }
};

export const getTransactionsByMonth = (month: Date, walletId?: string): Transaction[] => {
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
    logger.error("Failed to fetch transactions by month", { err: error, cause: error });
    throw new Error("Failed to fetch transactions by month", { cause: error });
  }
};

export type PossibleDuplicateTransaction = Pick<
  Transaction,
  "id" | "type" | "amount" | "notes" | "transactionDate"
> & { duplicateMatch: DuplicateMatch };

export const findPossibleDuplicateTransactions = (
  candidate: DuplicateCandidate,
): PossibleDuplicateTransaction[] => {
  try {
    const candidateDate =
      candidate.transactionDate instanceof Date
        ? candidate.transactionDate
        : new Date(candidate.transactionDate);

    const windowStart = new Date(
      candidateDate.getFullYear(),
      candidateDate.getMonth(),
      candidateDate.getDate() - 1,
      0,
      0,
      0,
      0,
    );
    const windowEnd = new Date(
      candidateDate.getFullYear(),
      candidateDate.getMonth(),
      candidateDate.getDate() + 1,
      23,
      59,
      59,
      999,
    );

    const rows = db
      .select({
        id: Transactions.id,
        type: Transactions.type,
        amount: Transactions.amount,
        notes: Transactions.notes,
        transactionDate: Transactions.transactionDate,
      })
      .from(Transactions)
      .where(
        and(
          eq(Transactions.type, candidate.type),
          eq(Transactions.amount, candidate.amount),
          gte(Transactions.transactionDate, windowStart),
          lte(Transactions.transactionDate, windowEnd),
        ),
      )
      .all();

    const matches = matchPossibleDuplicateTransactions(candidate, rows);
    const byId = new Map(rows.map((row) => [row.id, row]));

    return matches.flatMap((match) => {
      const row = byId.get(match.id);
      if (!row) return [];
      return [{ ...row, duplicateMatch: match }];
    });
  } catch (error) {
    logger.error("Failed to find possible duplicate transactions", {
      err: error,
      cause: error,
    });
    throw new Error("Failed to find possible duplicate transactions", { cause: error });
  }
};

export const createTransaction = (data: CreateTransactionInput): Transaction => {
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

      applyLedgerMovement(tx, data);
    });

    // db.insert(Transactions)
    //   .values({ id, ...data, transactionDate, createdAt })
    //   .run();

    return getTransactionById(id);
  } catch (error) {
    logger.error("Failed to create transaction", { err: error, cause: error });
    throw new Error("Failed to create transaction", { cause: error });
  }
};

export const updateTransaction = (
  id: string,
  data: Partial<CreateTransactionInput>,
): Transaction => {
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
        revertLedgerMovement(tx, oldTx);

        // Apply new transaction
        const newType = data.type ?? oldTx.type;
        const newAmount = data.amount ?? oldTx.amount;
        const newWalletId = data.walletId ?? oldTx.walletId;
        const newTargetWalletId = data.targetWalletId ?? oldTx.targetWalletId;

        applyLedgerMovement(tx, {
          type: newType,
          amount: newAmount,
          walletId: newWalletId,
          targetWalletId: newTargetWalletId,
        });
      }
    });

    return getTransactionById(id);
  } catch (error) {
    logger.error("Failed to update transaction", { err: error, cause: error });
    throw new Error("Failed to update transaction", { cause: error });
  }
};

export const deleteTransaction = (id: Transaction["id"]) => {
  try {
    const oldTx = getTransactionById(id);

    db.transaction((tx) => {
      tx.delete(Transactions).where(eq(Transactions.id, id)).run();
      tx.insert(Tombstones).values({ id, tableName: "transactions" }).run();

      revertLedgerMovement(tx, oldTx);
    });
  } catch (error) {
    logger.error("Failed to delete transaction", { err: error, cause: error });
    throw new Error("Failed to delete transaction", { cause: error });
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
      resetAllLedgerBalances(tx);
    });
  } catch (error) {
    logger.error("Failed to delete all transactions", { err: error, cause: error });
    throw new Error("Failed to delete all transactions", { cause: error });
  }
};

const getTransactionById = (id: Transaction["id"]): Transaction => {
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
    logger.error("Failed to fetch transaction by id", { err: error, cause: error });
    throw new Error("Failed to fetch transaction by id", { cause: error });
  }
};
