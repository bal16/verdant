import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { Link } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { PreferencesSection } from "@/components/settings/preferences-section";
import { SecuritySection } from "@/components/settings/security-section";
import { SyncCard } from "@/components/settings/sync-card";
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
  const foregroundColor = useThemeColor("--foreground");
  const mutedColor = useThemeColor("--muted-foreground");
  const destructiveColor = useThemeColor("--destructive");

  const handleDeleteRecords = () => {
    deleteAllTransactions();
    fetchWallets(); // Refresh wallets to get updated initial balances
    setDeleteRecordsOpen(false);
  };

  return (
    <View className="flex-1 pt-1 bg-background">
      <View className="items-center px-6 pt-2 pb-6">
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

        {/* Sync Card */}
        <SyncCard />

        {/* Configuration */}
        <SectionTitle title={t("configuration")} />
        <View className="mx-4 mb-6 overflow-hidden border rounded-2xl border-border bg-card">
          <Link href="/wallets" asChild>
            <Pressable
              className="flex-row items-center justify-between px-4 py-4 active:scale-[0.98] active:bg-muted"
              accessibilityRole="button"
              onPressIn={() => Haptics.selectionAsync()}
            >
              <View className="flex-row items-center flex-1">
                <View className="p-2 mr-3 rounded-xl bg-muted/40">
                  <Ionicons name="wallet-outline" size={20} color={foregroundColor} />
                </View>
                <Text className="text-base font-medium">{t("manage_wallets")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={mutedColor} />
            </Pressable>
          </Link>
          <Separator />
          <Link href="/categories" asChild>
            <Pressable
              className="flex-row items-center justify-between px-4 py-4 active:scale-[0.98] active:bg-muted"
              accessibilityRole="button"
              onPressIn={() => Haptics.selectionAsync()}
            >
              <View className="flex-row items-center flex-1">
                <View className="p-2 mr-3 rounded-xl bg-muted/40">
                  <Ionicons name="pricetag-outline" size={20} color={foregroundColor} />
                </View>
                <Text className="text-base font-medium">{t("manage_categories")}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={mutedColor} />
            </Pressable>
          </Link>
        </View>

        {/* Preferences */}
        <SectionTitle title={t("preferences_name")} />
        <PreferencesSection />

        {/* Security */}
        <SectionTitle title={t("security")} />
        <SecuritySection />

        {/* Danger Zone */}
        {/* <SectionTitle title="Danger Zone" /> */}
        <View className="mx-4 mb-8 overflow-hidden border rounded-2xl border-border bg-card">
          <Pressable
            className="flex-row items-center justify-between px-4 py-4 active:scale-[0.98] active:bg-destructive/10"
            accessibilityRole="button"
            accessible={true}
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setDeleteRecordsOpen(true);
            }}
          >
            <View className="flex-row items-center flex-1">
              <View className="p-2 mr-3 rounded-xl bg-destructive/20">
                <Ionicons name="trash-outline" size={20} color={destructiveColor} />
              </View>
              <Text className="text-sm font-medium text-destructive">
                {t("delete_all_records")}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* App Version */}
        <Text variant="small" className="text-center text-muted-foreground">
          Version 1.0.0
        </Text>
      </ScrollView>

      <AlertDialog open={deleteRecordsOpen} onOpenChange={setDeleteRecordsOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete_all_records")}</AlertDialogTitle>
            <AlertDialogDescription>{t("delete_all_records_message")}</AlertDialogDescription>
          </AlertDialogHeader>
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
