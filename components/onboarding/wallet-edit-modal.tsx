import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { getSymbol, sanitizeCurrencyInput } from "@/lib/currency-utils";
import type { OnboardingWallet, OnboardingWalletType } from "@/services/onboarding.service";
import type { Currency } from "@/store/useSettingsStore";

const WALLET_ICONS: IoniconsIconName[] = [
  "wallet-outline",
  "cash-outline",
  "card-outline",
  "phone-portrait-outline",
  "business-outline",
  "briefcase-outline",
  "library-outline",
  "gift-outline",
  "server-outline",
  "apps-outline",
];

const WALLET_TYPES: { value: OnboardingWalletType; labelKey: string }[] = [
  { value: "cash", labelKey: "wallet_type_cash" },
  { value: "bank", labelKey: "wallet_type_bank" },
  { value: "e-wallet", labelKey: "wallet_type_ewallet" },
];

export interface WalletEditModalProps {
  visible: boolean;
  wallet: OnboardingWallet | null;
  displayCurrency: Currency;
  onClose: () => void;
  onSave: (data: {
    name: string;
    type: OnboardingWalletType;
    icon: string;
    balanceDisplay: number;
  }) => void;
}

export const WalletEditModal = ({
  visible,
  wallet,
  displayCurrency,
  onClose,
  onSave,
}: WalletEditModalProps) => {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  const [name, setName] = useState("");
  const [type, setType] = useState<OnboardingWalletType>("cash");
  const [icon, setIcon] = useState<string>("wallet-outline");
  const [balanceText, setBalanceText] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (wallet) {
      setName(wallet.name);
      setType(wallet.type);
      setIcon(wallet.icon || "wallet-outline");
      setBalanceText(wallet.balanceDisplay > 0 ? String(wallet.balanceDisplay) : "");
    } else {
      setName("");
      setType("cash");
      setIcon("wallet-outline");
      setBalanceText("");
    }
    setNameError(null);
    setBalanceError(null);
  }, [visible, wallet]);

  const handleSave = () => {
    const trimmedName = name.trim();
    let hasError = false;

    if (!trimmedName) {
      setNameError(t("onboarding_wallet_name"));
      hasError = true;
    } else {
      setNameError(null);
    }

    const parsedBalance = balanceText.trim() === "" ? 0 : Number(balanceText);
    if (!Number.isFinite(parsedBalance) || parsedBalance < 0) {
      setBalanceError(t("onboarding_initial_balance"));
      hasError = true;
    } else {
      setBalanceError(null);
    }

    if (hasError) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSave({
      name: trimmedName,
      type,
      icon,
      balanceDisplay: parsedBalance,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 justify-end bg-black/60"
      >
        <View className="w-full max-h-[85%] rounded-t-2xl border border-border bg-card overflow-hidden">
          <View className="items-center pt-2 pb-1">
            <View className="w-10 h-1 rounded-full bg-border" />
          </View>
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 py-4 border-b border-border">
            <Text variant="h4" className="font-bold">
              {wallet ? t("onboarding_edit_wallet") : t("onboarding_add_wallet")}
            </Text>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="p-2.5 rounded-full active:bg-muted"
            >
              <Ionicons name="close" size={22} color={foregroundColor} />
            </Pressable>
          </View>

          <ScrollView
            className="px-5 py-4"
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View className="gap-5 pb-2">
              {/* Name */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_wallet_name")}
                </Text>
                <Input
                  value={name}
                  onChangeText={(val) => {
                    setName(val);
                    if (nameError && val.trim().length > 0) setNameError(null);
                  }}
                  placeholder={t("onboarding_wallet_name")}
                  maxLength={40}
                  autoFocus={!wallet}
                  className="bg-background border-border"
                />
                {nameError ? (
                  <Text variant="small" className="text-xs text-destructive">
                    {nameError}
                  </Text>
                ) : null}
              </View>

              {/* Wallet Type Segmented Selector */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_wallet_type")}
                </Text>
                <View className="flex-row gap-2">
                  {WALLET_TYPES.map((item) => {
                    const selected = type === item.value;
                    return (
                      <Pressable
                        key={item.value}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setType(item.value);
                        }}
                        accessibilityRole="button"
                        className={`flex-1 items-center justify-center py-2.5 px-2 rounded-xl border ${
                          selected
                            ? "bg-primary/15 border-primary"
                            : "bg-background border-border active:bg-muted"
                        }`}
                      >
                        <Text
                          variant="small"
                          className={
                            selected ? "font-semibold text-primary" : "text-muted-foreground"
                          }
                        >
                          {t(item.labelKey)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Initial Balance */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_initial_balance")}
                </Text>
                <Input
                  value={balanceText}
                  onChangeText={(val) => {
                    const sanitized = sanitizeCurrencyInput(val, displayCurrency);
                    setBalanceText(sanitized);
                    if (balanceError) setBalanceError(null);
                  }}
                  keyboardType="decimal-pad"
                  placeholder={displayCurrency === "IDR" ? "0" : "0.00"}
                  className="bg-background border-border"
                  leadingIcon={
                    <Text variant="small" className="font-semibold text-muted-foreground">
                      {getSymbol(displayCurrency)}
                    </Text>
                  }
                />
                {balanceError ? (
                  <Text variant="small" className="text-xs text-destructive">
                    {balanceError}
                  </Text>
                ) : null}
              </View>

              {/* Icon Picker */}
              <View className="gap-2">
                <Text variant="small" className="font-semibold">
                  {t("onboarding_wallet_icon")}
                </Text>
                <View className="flex-row flex-wrap gap-2.5">
                  {WALLET_ICONS.map((iconName) => {
                    const selected = icon === iconName;
                    return (
                      <Pressable
                        key={iconName}
                        onPress={() => {
                          Haptics.selectionAsync();
                          setIcon(iconName);
                        }}
                        accessibilityRole="button"
                        className={`w-12 h-12 rounded-xl items-center justify-center border ${
                          selected
                            ? "bg-primary/15 border-primary"
                            : "bg-background border-border active:bg-muted"
                        }`}
                      >
                        <Ionicons
                          name={iconName}
                          size={22}
                          color={selected ? primaryColor : mutedColor}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Actions */}
          <View className="flex-row gap-3 px-5 py-4 border-t border-border">
            <Button variant="outline" className="flex-1" onPress={onClose}>
              {t("cancel")}
            </Button>
            <Button className="flex-1" onPress={handleSave}>
              {t("save")}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
