import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { EmptyState } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { WalletSheet } from "@/components/wallets/wallet-sheet";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { useWalletStore } from "@/store/useWalletStore";

export default function WalletsScreen() {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const setEditingWallet = useWalletStore((state) => state.setEditingWallet);
  const walletError = useWalletStore((state) => state.error);
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const sheetRef = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");

  useEffect(() => {
    fetchWallets();
  }, [fetchWallets]);

  const handleAddWallet = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingWallet(null);
    sheetRef.current?.present();
  };

  return (
    <View className="flex-1 bg-background pt-2">
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="p-2.5 -ml-2.5 rounded-full active:bg-muted"
          >
            <Ionicons name="arrow-back" size={24} color={foregroundColor} />
          </Pressable>
          <Text variant="h3" className="font-bold">
            {t("manage_wallets")}
          </Text>
        </View>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11 shrink-0"
          accessibilityLabel="Add wallet"
          icon={<Ionicons name="add" size={20} color={foregroundColor} />}
          onPress={handleAddWallet}
        >
          {t("new_wallet")}
        </Button>
      </View>

      <ScrollView
        className="flex-1 pt-2"
        contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
      >
        {wallets.length === 0 && walletError ? (
          <View className="mt-10 items-center gap-3 px-4">
            <Text className="text-center text-destructive">{t("error_load_wallets")}</Text>
            <Button variant="outline" onPress={fetchWallets}>
              {t("onboarding_retry")}
            </Button>
          </View>
        ) : wallets.length === 0 ? (
          <EmptyState
            icon="wallet-outline"
            title={t("no_wallets_found")}
            actionLabel={t("onboarding_add_wallet")}
            onAction={handleAddWallet}
          />
        ) : null}
        <View>
          {wallets.map((wallet, index) => (
            <ListRow
              key={wallet.id}
              icon={(wallet.icon as any) || "wallet-outline"}
              iconColor={primaryColor}
              title={wallet.name}
              subtitle={t(
                wallet.type === "bank"
                  ? "wallet_type_bank"
                  : wallet.type === "e-wallet"
                    ? "wallet_type_ewallet"
                    : "wallet_type_cash",
              )}
              amountLabel={isBalanceHidden ? "********" : formatCurrency(wallet.balance)}
              onPress={() => {
                Haptics.selectionAsync();
                setEditingWallet(wallet);
                sheetRef.current?.present();
              }}
              accessibilityLabel={wallet.name}
              isLast={index === wallets.length - 1}
            />
          ))}
        </View>
      </ScrollView>

      <WalletSheet ref={sheetRef} />
    </View>
  );
}
