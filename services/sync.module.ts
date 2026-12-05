import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { Budgets, Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import { EventBus } from "@/lib/event-bus";
import { LedgerService } from "./ledger.service";

const dateSchema = z
  .union([z.string(), z.number(), z.date()])
  .transform((val) => (val instanceof Date ? val : new Date(val)))
  .refine((d) => !Number.isNaN(d.getTime()), { error: "Invalid timestamp" });

const nullableDateSchema = dateSchema.nullable().optional();

const syncTableNameSchema = z.enum(["wallets", "categories", "transactions", "budgets"]);
type SyncTableName = z.infer<typeof syncTableNameSchema>;

const syncTombstoneSchema = z.object({
  id: z.string().min(1),
  tableName: syncTableNameSchema,
  deletedAt: dateSchema,
});

const syncCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["income", "expense"]),
  icon: z.string(),
  color: z.string(),
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

const syncWalletSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    type: z.enum(["cash", "bank", "e-wallet"]),
    icon: z.string(),
    balance: z.number().int(),
    initialBalance: z.number().int().optional(),
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .transform((w) => ({
    ...w,
    initialBalance: w.initialBalance ?? w.balance,
  }));

const syncBudgetSchema = z.object({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  amount: z.number().int().positive(),
  period: z.enum(["daily", "weekly", "monthly"]),
  startDate: dateSchema,
  endDate: dateSchema,
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

const syncTransactionSchema = z.object({
  id: z.string().min(1),
  walletId: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  amount: z.number().int().positive(),
  type: z.enum(["income", "expense", "transfer"]),
  targetWalletId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  transactionDate: dateSchema,
  syncedAt: nullableDateSchema,
  createdAt: dateSchema,
  updatedAt: dateSchema,
});

export const syncPayloadSchema = z.object({
  tombstones: z.array(syncTombstoneSchema).optional().default([]),
  categories: z.array(syncCategorySchema).optional().default([]),
  wallets: z.array(syncWalletSchema).optional().default([]),
  budgets: z.array(syncBudgetSchema).optional().default([]),
  transactions: z.array(syncTransactionSchema).optional().default([]),
  exportedAt: z.string().optional(),
});

const TOMBSTONE_DELETE_PRIORITY: Record<SyncTableName, number> = {
  transactions: 0,
  budgets: 1,
  wallets: 2,
  categories: 3,
};

const TABLE_MAP = {
  wallets: Wallets,
  categories: Categories,
  transactions: Transactions,
  budgets: Budgets,
} as const;

export const SyncModule = {
  /**
   * Validates and merges a parsed sync JSON payload into the local SQLite database
   * using Last-Write-Wins (LWW) conflict resolution, 2-way tombstone propagation,
   * FK-safe import order, and atomic post-merge wallet balance recalculation.
   * Emits 'sync:completed' event on success.
   */
  async importData(parsedData: unknown): Promise<void> {
    const payload = syncPayloadSchema.parse(parsedData);

    db.transaction((tx) => {
      // Phase 1: Merge incoming tombstones in child-first order so FK constraints are respected
      const sortedTombstones = [...payload.tombstones].sort(
        (a, b) => TOMBSTONE_DELETE_PRIORITY[a.tableName] - TOMBSTONE_DELETE_PRIORITY[b.tableName],
      );

      for (const incoming of sortedTombstones) {
        const targetTable = TABLE_MAP[incoming.tableName];
        const incomingDeletedMs = incoming.deletedAt.getTime();

        const localRecord = tx
          .select()
          .from(targetTable)
          .where(eq(targetTable.id, incoming.id))
          .get();

        // Keep local record if its edit timestamp is newer than or equal to the remote deletion
        if (localRecord && localRecord.updatedAt.getTime() >= incomingDeletedMs) {
          continue;
        }

        if (localRecord) {
          // Guard parent deletions against active local child references (FK integrity)
          if (incoming.tableName === "wallets") {
            const hasTx = tx
              .select({ id: Transactions.id })
              .from(Transactions)
              .where(
                or(
                  eq(Transactions.walletId, incoming.id),
                  eq(Transactions.targetWalletId, incoming.id),
                ),
              )
              .limit(1)
              .all();
            if (hasTx.length > 0) continue;
          } else if (incoming.tableName === "categories") {
            const hasTx = tx
              .select({ id: Transactions.id })
              .from(Transactions)
              .where(eq(Transactions.categoryId, incoming.id))
              .limit(1)
              .all();
            const hasBudget = tx
              .select({ id: Budgets.id })
              .from(Budgets)
              .where(eq(Budgets.categoryId, incoming.id))
              .limit(1)
              .all();
            if (hasTx.length > 0 || hasBudget.length > 0) continue;
          }

          tx.delete(targetTable).where(eq(targetTable.id, incoming.id)).run();
        }

        const existingTombstone = tx
          .select()
          .from(Tombstones)
          .where(eq(Tombstones.id, incoming.id))
          .get();

        if (!existingTombstone) {
          tx.insert(Tombstones).values(incoming).run();
        } else if (incomingDeletedMs > existingTombstone.deletedAt.getTime()) {
          tx.update(Tombstones)
            .set({ deletedAt: incoming.deletedAt, tableName: incoming.tableName })
            .where(eq(Tombstones.id, incoming.id))
            .run();
        }
      }

      // Phase 2: Merge active records in parent-first FK order
      const mergeTable = <T extends { id: string; updatedAt: Date }>(table: any, items: T[]) => {
        for (const item of items) {
          const incomingUpdatedMs = item.updatedAt.getTime();

          const tombstone = tx.select().from(Tombstones).where(eq(Tombstones.id, item.id)).get();

          if (tombstone) {
            if (tombstone.deletedAt.getTime() >= incomingUpdatedMs) {
              continue;
            }
            // Incoming edit is strictly newer than tombstone — clear stale tombstone
            tx.delete(Tombstones).where(eq(Tombstones.id, item.id)).run();
          }

          const existing = tx.select().from(table).where(eq(table.id, item.id)).get();

          if (existing) {
            const existingUpdatedMs = new Date(existing.updatedAt).getTime();
            if (incomingUpdatedMs > existingUpdatedMs) {
              tx.update(table).set(item).where(eq(table.id, item.id)).run();
            }
          } else {
            tx.insert(table).values(item).run();
          }
        }
      };

      mergeTable(Categories, payload.categories);
      mergeTable(Wallets, payload.wallets);
      mergeTable(Budgets, payload.budgets);
      mergeTable(Transactions, payload.transactions);

      // Phase 3: Atomically recalculate all wallet balances from initialBalance + merged transactions
      LedgerService.recalculateAllWalletBalances(tx);
    });

    EventBus.emit("sync:completed");
  },

  /**
   * Retrieves all database tables for exporting.
   */
  async getExportData() {
    const wallets = db.select().from(Wallets).all();
    const categories = db.select().from(Categories).all();
    const transactions = db.select().from(Transactions).all();
    const budgets = db.select().from(Budgets).all();
    const tombstones = db.select().from(Tombstones).all();

    return {
      wallets,
      categories,
      transactions,
      budgets,
      tombstones,
      exportedAt: new Date().toISOString(),
    };
  },
};
