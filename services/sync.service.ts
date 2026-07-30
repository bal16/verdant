import { eq } from "drizzle-orm";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { db } from "@/db/client";
import { Budgets, Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

// ==========================================
// 1. Export Transactions CSV
// ==========================================
export const exportTransactionsCSV = async () => {
  try {
    const transactions = await db.select().from(Transactions).all();
    if (transactions.length === 0) {
      throw new Error("No transactions to export");
    }

    let csvContent =
      "ID,WalletID,CategoryID,Amount,Type,TargetWalletID,Notes,TransactionDate,CreatedAt,UpdatedAt\n";
    transactions.forEach((tx) => {
      const notes = tx.notes ? `"${tx.notes.replace(/"/g, '""')}"` : "";
      csvContent += `${tx.id},${tx.walletId},${tx.categoryId || ""},${tx.amount},${tx.type},${tx.targetWalletId || ""},${notes},${tx.transactionDate.toISOString()},${tx.createdAt.toISOString()},${tx.updatedAt.toISOString()}\n`;
    });

    const fileName = `transactions_export_${Date.now()}.csv`;
    const filePath = `${FileSystem.documentDirectory}${fileName}`;

    await FileSystem.writeAsStringAsync(filePath, csvContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(filePath);
    } else {
      throw new Error("Sharing is not available on this device");
    }
  } catch (error) {
    console.error("Failed to export CSV:", error);
    throw error;
  }
};

// ==========================================
// 2. Export All Data JSON
// ==========================================
export const exportDataJSON = async () => {
  try {
    const wallets = await db.select().from(Wallets).all();
    const categories = await db.select().from(Categories).all();
    const transactions = await db.select().from(Transactions).all();
    const budgets = await db.select().from(Budgets).all();
    const tombstones = await db.select().from(Tombstones).all();

    const data = {
      wallets,
      categories,
      transactions,
      budgets,
      tombstones,
      exportedAt: new Date().toISOString(),
    };

    const jsonContent = JSON.stringify(data, null, 2);
    const fileName = `spendsense_backup_${Date.now()}.json`;
    const filePath = `${FileSystem.documentDirectory}${fileName}`;

    await FileSystem.writeAsStringAsync(filePath, jsonContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(filePath);
    } else {
      throw new Error("Sharing is not available on this device");
    }
  } catch (error) {
    console.error("Failed to export JSON:", error);
    throw error;
  }
};

// ==========================================
// 3. Import & Merge JSON
// ==========================================
export const importDataJSON = async () => {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/json",
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return false; // User cancelled
    }

    const fileUri = result.assets[0].uri;
    const fileContent = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    const parsedData = JSON.parse(fileContent);

    if (!parsedData.wallets || !parsedData.categories || !parsedData.transactions) {
      throw new Error("Invalid backup file format");
    }

    await db.transaction((tx) => {
      // Helper function to process tables
      const processTable = (table: any, items: any[], tableName: string) => {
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
              insertPayload.deletedAt = new Date(insertPayload.deletedAt); // For tombstones

            tx.insert(table).values(insertPayload).run();
          }
        });
      };

      // Process Tombstones first to ensure we know what was deleted remotely!
      processTable(Tombstones, parsedData.tombstones, "tombstones");

      processTable(Categories, parsedData.categories, "categories");
      processTable(Wallets, parsedData.wallets, "wallets");
      processTable(Budgets, parsedData.budgets, "budgets");
      processTable(Transactions, parsedData.transactions, "transactions");
    });

    // Refresh Stores
    useWalletStore.getState().fetchWallets();
    useCategoryStore.getState().fetchCategories();
    useTransactionStore.getState().fetchTransactions();
    useBudgetStore.getState().fetchBudgets();

    return true;
  } catch (error) {
    console.error("Failed to import JSON:", error);
    throw error;
  }
};
