import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { db } from "@/db/client";
import { Transactions } from "@/db/schema";
import { createLogger } from "@/lib/logger";
import { SyncModule } from "./sync.module";

const logger = createLogger("SyncFileAdapter");

export const SyncFileAdapter = {
  async exportTransactionsCSV() {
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
      logger.error("Failed to export CSV", { err: error, cause: error });
      throw error;
    }
  },

  async exportDataJSON() {
    try {
      const data = await SyncModule.getExportData();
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
      logger.error("Failed to export JSON", { err: error, cause: error });
      throw error;
    }
  },

  async importDataJSON() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return false;
      }

      const fileUri = result.assets[0].uri;
      const fileContent = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const parsedData = JSON.parse(fileContent);

      if (!parsedData.wallets || !parsedData.categories || !parsedData.transactions) {
        throw new Error("Invalid backup file format");
      }

      await SyncModule.importData(parsedData);
      return true;
    } catch (error) {
      logger.error("Failed to import JSON", { err: error, cause: error });
      throw error;
    }
  },
};
