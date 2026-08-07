import { eq } from "drizzle-orm";
import { Budgets, Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import { EventBus } from "@/lib/event-bus";
import { db } from "@/db/client";

export const SyncModule = {
  /**
   * Processes a parsed sync JSON payload and merges it into the local database
   * using a Last-Write-Wins (LWW) conflict resolution algorithm.
   * Emits 'sync:completed' event on success.
   *
   * @param parsedData The raw JSON parsed data containing tombstones, categories, wallets, budgets, and transactions
   */
  async importData(parsedData: any) {
    await db.transaction((tx) => {
      const processTable = (table: any, items: any[]) => {
        if (!items) return;

        items.forEach((item) => {
          // 1. Check Tombstones
          const tombstone = tx.select().from(Tombstones).where(eq(Tombstones.id, item.id)).get();
          if (tombstone) return;

          // 2. Check if exists
          const existing = tx.select().from(table).where(eq(table.id, item.id)).get();

          // 3. Merge Logic
          if (existing) {
            const existingUpdated = new Date(existing.updatedAt).getTime();
            const incomingUpdated = new Date(item.updatedAt).getTime();

            if (incomingUpdated > existingUpdated) {
              const updatePayload = { ...item };
              if (updatePayload.createdAt)
                updatePayload.createdAt = new Date(updatePayload.createdAt);
              if (updatePayload.updatedAt)
                updatePayload.updatedAt = new Date(updatePayload.updatedAt);
              if (updatePayload.transactionDate)
                updatePayload.transactionDate = new Date(updatePayload.transactionDate);
              if (updatePayload.startDate)
                updatePayload.startDate = new Date(updatePayload.startDate);
              if (updatePayload.endDate) updatePayload.endDate = new Date(updatePayload.endDate);

              tx.update(table).set(updatePayload).where(eq(table.id, item.id)).run();
            }
          } else {
            const insertPayload = { ...item };
            if (insertPayload.createdAt)
              insertPayload.createdAt = new Date(insertPayload.createdAt);
            if (insertPayload.updatedAt)
              insertPayload.updatedAt = new Date(insertPayload.updatedAt);
            if (insertPayload.transactionDate)
              insertPayload.transactionDate = new Date(insertPayload.transactionDate);
            if (insertPayload.startDate)
              insertPayload.startDate = new Date(insertPayload.startDate);
            if (insertPayload.endDate) insertPayload.endDate = new Date(insertPayload.endDate);
            if (insertPayload.deletedAt)
              insertPayload.deletedAt = new Date(insertPayload.deletedAt);

            tx.insert(table).values(insertPayload).run();
          }
        });
      };

      processTable(Tombstones, parsedData.tombstones);
      processTable(Categories, parsedData.categories);
      processTable(Wallets, parsedData.wallets);
      processTable(Budgets, parsedData.budgets);
      processTable(Transactions, parsedData.transactions);
    });

    // Invalidate UI
    EventBus.emit("sync:completed");
  },

  /**
   * Retrieves all database tables for exporting.
   */
  async getExportData() {
    const wallets = await db.select().from(Wallets).all();
    const categories = await db.select().from(Categories).all();
    const transactions = await db.select().from(Transactions).all();
    const budgets = await db.select().from(Budgets).all();
    const tombstones = await db.select().from(Tombstones).all();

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
