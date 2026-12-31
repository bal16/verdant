import Ionicons from "@react-native-vector-icons/ionicons";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, ScrollView, View } from "react-native";
import { CloudStatusRow } from "@/components/settings/cloud-status-row";
import { SettingRow } from "@/components/settings/setting-row";
import { PreferencesSection } from "@/components/settings/preferences-section";
import { SecuritySection } from "@/components/settings/security-section";
import { UserCard } from "@/components/settings/user-card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

export default function Settings() {
  const [deleteRecordsOpen, setDeleteRecordsOpen] = useState(false);
  const deleteAllTransactions = useTransactionStore((state) => state.deleteAllTransactions);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const { t } = useTranslation();
  const router = useRouter();
  const mutedColor = useThemeColor("--muted-foreground");
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  const handleDeleteRecords = () => {
    deleteAllTransactions();
    fetchWallets(); // Refresh wallets to get updated initial balances
    setDeleteRecordsOpen(false);
  };

  return (
    <View className="flex-1 pt-1 bg-background">
      <View className="px-6 pt-2 pb-6">
        <Text variant="h3" className="font-bold">
          {t("settings")}
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <UserCard />

        {/* Preferences */}
        <SectionTitle title={t("preferences_name")} />
        <PreferencesSection />

        {/* Data */}
        <SectionTitle title={t("data_section")} />
        <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
          <SettingRow
            icon="wallet-outline"
            title={t("manage_wallets")}
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/wallets");
            }}
            trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
          />
          <Separator />
          <SettingRow
            icon="pricetag-outline"
            title={t("manage_categories")}
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/categories");
            }}
            trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
          />
          <Separator />
          <SettingRow
            icon="archive-outline"
            title={t("backup_restore")}
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/backup-restore");
            }}
            trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
          />
          {Platform.OS === "android" ? (
            <>
              <Separator />
              <SettingRow
                icon="notifications-outline"
                title={t("quick_insert_section")}
                subtitle={t("quick_insert_settings_subtitle")}
                onPress={() => {
                  Haptics.selectionAsync();
                  router.push("/quick-insert");
                }}
                trailing={<Ionicons name="chevron-forward" size={16} color={mutedColor} />}
              />
            </>
          ) : null}
        </View>

        {/* Security */}
        <SectionTitle title={t("security")} />
        <SecuritySection />

        {/* Account & sync */}
        <SectionTitle title={t("account_sync_section")} />
        <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
          <CloudStatusRow />
        </View>

        {/* Danger Zone */}
        <SectionTitle title={t("danger_zone")} />
        <View className="mx-4 mb-8 overflow-hidden border rounded-2xl border-border bg-card">
          <SettingRow
            icon="trash-outline"
            title={t("delete_all_records")}
            subtitle={t("danger_zone_subtitle")}
            destructive
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setDeleteRecordsOpen(true);
            }}
          />
        </View>

        <Text variant="small" className="text-center text-muted-foreground">
          {t("app_version", { version: appVersion })}
        </Text>
      </ScrollView>

      <AlertDialog open={deleteRecordsOpen} onOpenChange={setDeleteRecordsOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete_all_records")}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogDescription>{t("delete_all_records_message")}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteRecordsOpen(false)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDeleteRecords} className="bg-destructive">
              <Text className="font-medium text-destructive-foreground">{t("delete")}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}

const SectionTitle = ({ title }: { title: string }) => {
  return (
    <Text variant="small" className="px-6 mb-4 font-semibold text-muted-foreground">
      {title}
    </Text>
  );
};
