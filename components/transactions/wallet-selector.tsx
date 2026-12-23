import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
import { StripFade } from "@/components/transactions/strip-fade";
import { Text } from "@/components/ui/text";
import type { TransactionType } from "@/hooks/useTransactionForm";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { cn } from "@/lib/utils";
import { useWalletStore } from "@/store/useWalletStore";

interface Wallet {
  id: string;
  name: string;
  icon: string;
  balance?: number;
}

export interface WalletSelectorProps {
  transactionType: TransactionType;
  wallets: Wallet[];
  selectedWalletId: string;
  setSelectedWalletId: (id: string) => void;
  targetWalletId: string;
  setTargetWalletId: (id: string) => void;
}

export const WalletSelector = ({
  transactionType,
  wallets,
  selectedWalletId,
  setSelectedWalletId,
  targetWalletId,
  setTargetWalletId,
}: WalletSelectorProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const foregroundColor = useThemeColor("--foreground");

  const renderWalletChip = (
    wallet: Wallet,
    isSelected: boolean,
    onPress: () => void,
    disabled = false,
  ) => (
    <AnimatedPressable
      key={wallet.id}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected, disabled }}
      accessibilityLabel={wallet.name}
      accessibilityHint={disabled ? t("same_wallet") : undefined}
      className={cn(
        "h-11 flex-none flex-row items-center gap-2 rounded-xl border px-3",
        isSelected
          ? "border-primary bg-primary/15"
          : disabled
            ? "border-dashed border-border bg-muted/40 opacity-60"
            : "border-border bg-card",
      )}
    >
      <Text className={isSelected ? "text-primary" : "text-muted-foreground"}>
        <Ionicons name={wallet.icon as IoniconsIconName} size={18} color="currentColor" />
      </Text>
      <View>
        <Text
          className={cn("text-sm font-medium", isSelected ? "text-primary" : "text-foreground")}
          numberOfLines={1}
        >
          {wallet.name}
        </Text>
        {wallet.balance !== undefined ? (
          <Text
            className={cn("text-[11px]", isSelected ? "text-primary" : "text-muted-foreground")}
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
          >
            {isBalanceHidden ? "********" : formatCurrency(wallet.balance)}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  );

  const renderStrip = (label: string, accessibilityLabel: string, content: ReactNode) => (
    <View className="flex-row items-center gap-2">
      <Text className="w-8 text-xs text-muted-foreground">{label}</Text>
      <View className="flex-1">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingRight: 32, gap: 8 }}
          accessibilityRole="radiogroup"
          accessibilityLabel={accessibilityLabel}
        >
          {content}
        </ScrollView>
        <StripFade />
      </View>
    </View>
  );

  if (transactionType === "transfer") {
    const canSwap = !!selectedWalletId && !!targetWalletId && selectedWalletId !== targetWalletId;

    return (
      <View className="mt-2 gap-1">
        {renderStrip(
          t("from_label"),
          t("from_wallet"),
          wallets.map((wallet) =>
            renderWalletChip(wallet, selectedWalletId === wallet.id, () =>
              setSelectedWalletId(wallet.id),
            ),
          ),
        )}

        <View className="items-center py-1">
          <AnimatedPressable
            onPress={() => {
              setSelectedWalletId(targetWalletId);
              setTargetWalletId(selectedWalletId);
            }}
            disabled={!canSwap}
            accessibilityRole="button"
            accessibilityLabel="Swap wallets"
            accessibilityState={{ disabled: !canSwap }}
            className="h-9 w-9 items-center justify-center rounded-full bg-secondary active:opacity-70 disabled:opacity-40"
          >
            <Ionicons name="swap-vertical" size={18} color={foregroundColor} />
          </AnimatedPressable>
        </View>

        {renderStrip(
          t("to_label"),
          t("to_wallet"),
          wallets.map((wallet) =>
            renderWalletChip(
              wallet,
              targetWalletId === wallet.id,
              () => setTargetWalletId(wallet.id),
              wallet.id === selectedWalletId,
            ),
          ),
        )}
      </View>
    );
  }

  return (
    <View className="mt-2">
      <Text className="mb-1.5 text-xs text-muted-foreground">{t("wallet")}</Text>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="-mx-4"
          contentContainerStyle={{ paddingHorizontal: 16, paddingRight: 40, gap: 8 }}
          accessibilityRole="radiogroup"
          accessibilityLabel={t("wallet")}
        >
          {wallets.map((wallet) =>
            renderWalletChip(wallet, selectedWalletId === wallet.id, () =>
              setSelectedWalletId(wallet.id),
            ),
          )}
        </ScrollView>
        <StripFade />
      </View>
    </View>
  );
};
