import Ionicons from "@react-native-vector-icons/ionicons";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SettingRow } from "@/components/settings/setting-row";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import {
  exportSyncDataJSON,
  exportTransactionsCSV,
  importSyncDataJSON,
} from "@/services/sync-file.adapter";

export default function BackupRestoreScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const foregroundColor = useThemeColor("--foreground");
  const [isBusy, setIsBusy] = useState(false);

  const handleExportJSON = async () => {
    try {
      setIsBusy(true);
      await exportSyncDataJSON();
    } catch {
      Alert.alert(t("export_failed"), t("export_backup_failed_message"));
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportJSON = async () => {
    try {
      setIsBusy(true);
      const success = await importSyncDataJSON();
      if (success) {
        Alert.alert(t("restore_successful"), t("restore_merged_message"));
      }
    } catch {
      Alert.alert(t("restore_failed"), t("restore_backup_failed_message"));
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportCSV = async () => {
    try {
      await exportTransactionsCSV();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t("export_csv_failed_message");
      Alert.alert(t("export_failed"), message);
    }
  };

  const actionPress = (handler: () => void | Promise<void>) =>
    isBusy ? undefined : () => void handler();

  return (
    <View className="flex-1 bg-background pt-2">
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-border">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          className="p-2.5 -ml-2.5 rounded-full active:bg-muted"
        >
          <Ionicons name="arrow-back" size={24} color={foregroundColor} />
        </Pressable>
        <Text variant="h3" className="font-bold">
          {t("backup_restore")}
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <Text variant="small" className="mt-1 mb-2 font-semibold text-muted-foreground">
          {t("backup_export_label")}
        </Text>
        <View className="overflow-hidden rounded-2xl border border-border bg-card">
          <SettingRow
            icon="download-outline"
            title={t("export_json")}
            subtitle={t("backup_export_json_desc")}
            onPress={actionPress(handleExportJSON)}
            accessibilityLabel={t("export_json")}
          />
          <Separator />
          <SettingRow
            icon="document-text-outline"
            title={t("export_transactions_csv")}
            subtitle={t("backup_export_csv_desc")}
            onPress={actionPress(handleExportCSV)}
            accessibilityLabel={t("export_transactions_csv")}
          />
        </View>

        <Text variant="small" className="mt-4 mb-2 font-semibold text-muted-foreground">
          {t("backup_restore_label")}
        </Text>
        <View className="overflow-hidden rounded-2xl border border-border bg-card">
          <SettingRow
            icon="cloud-upload-outline"
            title={t("import_json")}
            subtitle={t("backup_import_json_desc")}
            onPress={actionPress(handleImportJSON)}
            accessibilityLabel={t("import_json")}
          />
        </View>
      </ScrollView>
    </View>
  );
}
