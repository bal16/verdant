import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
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
  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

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
          size="icon"
          className="h-11 w-11"
          accessibilityLabel="Add wallet"
          icon={<Ionicons name="add" size={24} color={foregroundColor} />}
          onPress={handleAddWallet}
        />
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 24 }}>
        {wallets.length === 0 && walletError ? (
          <View className="mt-10 items-center gap-3">
            <Text className="text-center text-destructive">{t("error_load_wallets")}</Text>
            <Button variant="outline" onPress={fetchWallets}>
              {t("onboarding_retry")}
            </Button>
          </View>
        ) : wallets.length === 0 ? (
          <View className="mt-10 items-center gap-3">
            <Text className="text-center text-muted-foreground">{t("no_wallets_found")}</Text>
            <Button variant="outline" onPress={handleAddWallet}>
              {t("onboarding_add_wallet")}
            </Button>
          </View>
        ) : null}
        <View className="space-y-3 gap-3">
          {wallets.map((wallet) => (
            <Pressable
              key={wallet.id}
              accessibilityRole="button"
              accessibilityLabel={wallet.name}
              className="flex-row items-center justify-between p-4 border rounded-2xl border-border bg-card active:scale-[0.98] active:bg-muted"
              onPress={() => {
                Haptics.selectionAsync();
                setEditingWallet(wallet);
                sheetRef.current?.present();
              }}
            >
              <View className="flex-row items-center gap-4">
                <View className="items-center justify-center w-12 h-12 rounded-xl bg-primary/10">
                  <Ionicons
                    name={(wallet.icon as any) || "wallet-outline"}
                    size={24}
                    color={primaryColor}
                  />
                </View>
                <View>
                  <Text variant="p" className="font-semibold text-lg">
                    {wallet.name}
                  </Text>
                  <Text variant="small" className="text-muted-foreground capitalize">
                    {t(
                      wallet.type === "bank"
                        ? "wallet_type_bank"
                        : wallet.type === "e-wallet"
                          ? "wallet_type_ewallet"
                          : "wallet_type_cash",
                    )}
                  </Text>
                </View>
              </View>
              <View className="items-end gap-1">
                <Text
                  variant="p"
                  className="font-semibold text-lg"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {isBalanceHidden ? "********" : formatCurrency(wallet.balance)}
                </Text>
                <Ionicons name="create-outline" size={16} color={mutedColor} />
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <WalletSheet ref={sheetRef} />
    </View>
  );
}
