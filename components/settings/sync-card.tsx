import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";
import {
  exportSyncDataJSON,
  exportTransactionsCSV,
  importSyncDataJSON,
} from "@/services/sync-file.adapter";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

export const SyncCard = () => {
  const { t } = useTranslation();
  const [isSyncing, setIsSyncing] = useState(false);

  const handleExportJSON = async () => {
    try {
      setIsSyncing(true);
      await exportSyncDataJSON();
    } catch {
      Alert.alert(t("export_failed"), t("export_backup_failed_message"));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportJSON = async () => {
    try {
      setIsSyncing(true);
      const success = await importSyncDataJSON();
      if (success) {
        Alert.alert(t("restore_successful"), t("restore_merged_message"));
      }
    } catch {
      Alert.alert(t("restore_failed"), t("restore_backup_failed_message"));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await exportTransactionsCSV();
    } catch (error: any) {
      Alert.alert(t("export_failed"), error.message || t("export_csv_failed_message"));
    }
  };

  return (
    <View
      className="flex mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card"
      accessible={true}
    >
      <View className="flex-row items-center justify-between p-4 border-b border-border/40">
        <View className="flex-1">
          <Text variant="p" className="font-semibold text-lg">
            {t("cloud_sync")}
          </Text>
          <Text variant="small" className="text-muted-foreground mt-0.5">
            {t("cloud_sync_subtitle")}
          </Text>
        </View>
        <View className="shrink-0 ml-3 px-2.5 py-1 rounded-full border border-border bg-muted/40">
          <Text variant="small" className="text-xs font-medium text-muted-foreground">
            {t("coming_soon_title")}
          </Text>
        </View>
      </View>

      <View className="p-4">
        <Text variant="small" className="font-medium text-muted-foreground mb-4">
          {t("local_backup")}
        </Text>
        <View className="w-full space-y-2 gap-y-2">
          <View className="flex-row gap-x-2">
            <Button
              className="flex-1 bg-muted/30"
              variant="outline"
              onPress={handleExportJSON}
              disabled={isSyncing}
            >
              {t("export_json")}
            </Button>
            <Button
              className="flex-1 bg-muted/30"
              variant="outline"
              onPress={handleImportJSON}
              disabled={isSyncing}
            >
              {t("import_json")}
            </Button>
          </View>
          <Button
            className="w-full bg-muted/30"
            variant="outline"
            onPress={handleExportCSV}
            disabled={isSyncing}
          >
            {t("export_transactions_csv")}
          </Button>
        </View>
      </View>
    </View>
  );
};
