import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";
import { SettingRow } from "@/components/settings/setting-row";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import {
  exportSyncDataJSON,
  exportTransactionsCSV,
  importSyncDataJSON,
} from "@/services/sync-file.adapter";

// Backup actions live behind one row in Settings > Data. The handlers are
// the former SyncCard ones, unchanged: export opens the system share sheet,
// import opens the document picker, and failures surface their alerts.
export const BackupRestoreSheet = forwardRef<BottomSheetModal>((_, ref) => {
  const { t } = useTranslation();
  const sheetRef = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => sheetRef.current as BottomSheetModal);
  useBottomSheetBackHandler(sheetRef);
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
    } catch (error: any) {
      Alert.alert(t("export_failed"), error.message || t("export_csv_failed_message"));
    }
  };

  const actionPress = (handler: () => void | Promise<void>) =>
    isBusy ? undefined : () => void handler();

  return (
    <BottomSheet ref={sheetRef} snapPoints={["60%"]}>
      <View className="pb-4">
        <Text variant="h3" className="mb-1 text-center">
          {t("backup_restore")}
        </Text>

        <Text variant="small" className="mt-4 mb-2 font-semibold text-muted-foreground">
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
      </View>
    </BottomSheet>
  );
});

BackupRestoreSheet.displayName = "BackupRestoreSheet";
