import { eq } from "drizzle-orm";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { db } from "@/db/client";
import { Budgets, Categories, Tombstones, Transactions, Wallets } from "@/db/schema";
import { SyncEngine } from "@/services/sync-engine.service";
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
      SyncEngine.processSyncPayload(tx, parsedData);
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
