import { eq } from "drizzle-orm";
import { Budgets, Categories, Tombstones, Transactions, Wallets } from "@/db/schema";

export const SyncEngine = {
  /**
   * Processes a parsed sync JSON payload and merges it into the local database
   * using a Last-Write-Wins (LWW) conflict resolution algorithm.
   *
   * @param tx The Drizzle transaction object
   * @param parsedData The raw JSON parsed data containing tombstones, categories, wallets, budgets, and transactions
   */
  processSyncPayload(tx: any, parsedData: any) {
    const processTable = (table: any, items: any[]) => {
      if (!items) return;

      items.forEach((item) => {
        // 1. Check Tombstones (Has this record been deleted locally?)
        const tombstone = tx.select().from(Tombstones).where(eq(Tombstones.id, item.id)).get();
        if (tombstone) {
          // Already deleted locally, ignore the incoming record
          return;
        }

        // 2. Check if exists
        const existing = tx.select().from(table).where(eq(table.id, item.id)).get();

        // 3. Merge Logic
        if (existing) {
          // Compare updatedAt
          const existingUpdated = new Date(existing.updatedAt).getTime();
          const incomingUpdated = new Date(item.updatedAt).getTime();

          if (incomingUpdated > existingUpdated) {
            // Convert string dates back to Date objects for Drizzle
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
          // Insert new record
          const insertPayload = { ...item };
          if (insertPayload.createdAt) insertPayload.createdAt = new Date(insertPayload.createdAt);
          if (insertPayload.updatedAt) insertPayload.updatedAt = new Date(insertPayload.updatedAt);
          if (insertPayload.transactionDate)
            insertPayload.transactionDate = new Date(insertPayload.transactionDate);
          if (insertPayload.startDate) insertPayload.startDate = new Date(insertPayload.startDate);
          if (insertPayload.endDate) insertPayload.endDate = new Date(insertPayload.endDate);
          if (insertPayload.deletedAt) insertPayload.deletedAt = new Date(insertPayload.deletedAt); // For tombstones

          tx.insert(table).values(insertPayload).run();
        }
      });
    };

    // Process Tombstones first to ensure we know what was deleted remotely!
    processTable(Tombstones, parsedData.tombstones);

    processTable(Categories, parsedData.categories);
    processTable(Wallets, parsedData.wallets);
    processTable(Budgets, parsedData.budgets);
    processTable(Transactions, parsedData.transactions);
  },
};
