import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { WalletEditModal } from "@/components/onboarding/wallet-edit-modal";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { getLocale, getSymbol } from "@/lib/currency-utils";
import type { OnboardingWallet, OnboardingWalletType } from "@/services/onboarding.service";
import type { Currency } from "@/store/useSettingsStore";

const WALLET_TYPE_LABEL_KEYS: Record<OnboardingWalletType, string> = {
  cash: "wallet_type_cash",
  bank: "wallet_type_bank",
  "e-wallet": "wallet_type_ewallet",
};

const formatDisplayBalance = (amount: number, currency: Currency): string => {
  const formatted = new Intl.NumberFormat(getLocale(currency), {
    minimumFractionDigits: currency === "IDR" ? 0 : 2,
    maximumFractionDigits: currency === "IDR" ? 0 : 2,
  }).format(amount);
  return `${getSymbol(currency)}${formatted}`;
};

export interface StepWalletsProps {
  wallets: OnboardingWallet[];
  displayCurrency: Currency;
  onAddWallet: (data: {
    name: string;
    type: OnboardingWalletType;
    icon: string;
    balanceDisplay: number;
  }) => void;
  onUpdateWallet: (
    tempId: string,
    data: {
      name: string;
      type: OnboardingWalletType;
      icon: string;
      balanceDisplay: number;
    },
  ) => void;
  onDeleteWallet: (tempId: string) => void;
}

export const StepWallets = ({
  wallets,
  displayCurrency,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
}: StepWalletsProps) => {
  const { t } = useTranslation();
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");
  const destructiveColor = useThemeColor("--destructive");

  const [modalVisible, setModalVisible] = useState(false);
  const [editingWallet, setEditingWallet] = useState<OnboardingWallet | null>(null);

  const handleOpenCreate = () => {
    Haptics.selectionAsync();
    setEditingWallet(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (wallet: OnboardingWallet) => {
    Haptics.selectionAsync();
    setEditingWallet(wallet);
    setModalVisible(true);
  };

  const handleDelete = (tempId: string) => {
    if (wallets.length <= 1) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert(t("onboarding_wallets_title"), t("onboarding_min_wallet_error"));
      return;
    }
    Haptics.selectionAsync();
    onDeleteWallet(tempId);
  };

  const handleSave = (data: {
    name: string;
    type: OnboardingWalletType;
    icon: string;
    balanceDisplay: number;
  }) => {
    if (editingWallet) {
      onUpdateWallet(editingWallet.tempId, data);
    } else {
      onAddWallet(data);
    }
    setModalVisible(false);
    setEditingWallet(null);
  };

  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View className="mb-6">
          <Text variant="h2" className="font-bold mb-1.5">
            {t("onboarding_wallets_title")}
          </Text>
          <Text variant="muted" className="leading-6">
            {t("onboarding_wallets_subtitle")}
          </Text>
        </View>

        {/* Wallet List */}
        <View className="gap-3 mb-5">
          {wallets.map((wallet) => (
            <Pressable
              key={wallet.tempId}
              onPress={() => handleOpenEdit(wallet)}
              accessibilityRole="button"
              className="flex-row items-center justify-between p-4 rounded-2xl border border-border bg-card active:scale-[0.99] active:bg-muted/40"
            >
              <View className="flex-row items-center gap-3.5 flex-1 mr-2">
                <View className="w-11 h-11 rounded-xl bg-primary/15 items-center justify-center">
                  <Ionicons
                    name={(wallet.icon as IoniconsIconName) || "wallet-outline"}
                    size={22}
                    color={primaryColor}
                  />
                </View>
                <View className="flex-1">
                  <Text variant="p" className="font-semibold leading-5" numberOfLines={1}>
                    {wallet.name}
                  </Text>
                  <View className="flex-row items-center gap-2 mt-1">
                    <View className="px-2 py-0.5 rounded-md bg-muted">
                      <Text variant="small" className="text-xs text-muted-foreground">
                        {t(WALLET_TYPE_LABEL_KEYS[wallet.type])}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View className="flex-row items-center gap-2">
                <Text
                  variant="p"
                  className="font-semibold text-base"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {formatDisplayBalance(wallet.balanceDisplay, displayCurrency)}
                </Text>
                <Pressable
                  onPress={() => handleOpenEdit(wallet)}
                  hitSlop={3}
                  accessibilityRole="button"
                  accessibilityLabel={t("onboarding_edit_wallet")}
                  className="p-2.5 rounded-lg active:bg-muted"
                >
                  <Ionicons name="create-outline" size={18} color={mutedColor} />
                </Pressable>
                <Pressable
                  onPress={() => handleDelete(wallet.tempId)}
                  hitSlop={3}
                  accessibilityRole="button"
                  accessibilityLabel={t("delete")}
                  className={`p-2.5 rounded-lg active:bg-destructive/15 ${
                    wallets.length <= 1 ? "opacity-40" : ""
                  }`}
                >
                  <Ionicons name="trash-outline" size={18} color={destructiveColor} />
                </Pressable>
              </View>
            </Pressable>
          ))}
        </View>

        {/* Add Wallet Button */}
        <Button
          variant="outline"
          className="w-full rounded-2xl border-dashed"
          icon={<Ionicons name="add" size={20} color={primaryColor} />}
          textClassName="text-primary font-semibold"
          onPress={handleOpenCreate}
        >
          {t("onboarding_add_wallet")}
        </Button>
      </ScrollView>

      <WalletEditModal
        visible={modalVisible}
        wallet={editingWallet}
        displayCurrency={displayCurrency}
        onClose={() => {
          setModalVisible(false);
          setEditingWallet(null);
        }}
        onSave={handleSave}
      />
    </>
  );
};
