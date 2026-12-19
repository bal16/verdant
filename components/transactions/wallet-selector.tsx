import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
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
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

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
      accessibilityState={{ selected: isSelected, disabled }}
      accessibilityLabel={wallet.name}
      accessibilityHint={disabled ? t("same_wallet") : undefined}
      className={cn(
        "flex-row items-center min-h-11 px-4 py-2 rounded-xl border",
        isSelected
          ? "bg-primary/15 border-primary"
          : disabled
            ? "bg-muted/40 border-dashed border-border"
            : "bg-card border-border",
      )}
    >
      <Text className={cn("mr-2", isSelected ? "text-primary" : "text-muted-foreground")}>
        <Ionicons name={wallet.icon as IoniconsIconName} size={18} color="currentColor" />
      </Text>
      <View>
        <Text className={cn("font-medium", isSelected ? "text-primary" : "text-foreground")}>
          {wallet.name}
        </Text>
        {wallet.balance !== undefined ? (
          <Text
            variant="small"
            className={isSelected ? "text-primary" : "text-muted-foreground"}
            style={{ fontVariant: ["tabular-nums"] }}
            numberOfLines={1}
          >
            {isBalanceHidden ? "********" : formatCurrency(wallet.balance)}
          </Text>
        ) : null}
      </View>
      {disabled ? (
        <Ionicons name="ban-outline" size={16} color={mutedColor} style={{ marginLeft: 8 }} />
      ) : isSelected ? (
        <Ionicons name="checkmark" size={16} color={primaryColor} style={{ marginLeft: 8 }} />
      ) : null}
    </AnimatedPressable>
  );

  const canSwap = selectedWalletId && targetWalletId && selectedWalletId !== targetWalletId;

  return (
    <>
      <View className="px-4 py-3">
        <Text className="mb-3 text-sm font-semibold text-muted-foreground">
          {transactionType === "transfer" ? t("from_wallet") : t("wallet")}
        </Text>
        <View className="flex-row flex-wrap gap-3">
          {wallets.map((wallet) =>
            renderWalletChip(wallet, selectedWalletId === wallet.id, () =>
              setSelectedWalletId(wallet.id),
            ),
          )}
        </View>
      </View>

      {transactionType === "transfer" && (
        <View className="px-4 pb-4">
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
              className="size-11 items-center justify-center rounded-full border border-border bg-card active:bg-muted disabled:opacity-40"
            >
              <Ionicons name="swap-vertical" size={20} color={foregroundColor} />
            </AnimatedPressable>
          </View>
          <Text className="mb-3 text-sm font-semibold text-muted-foreground">{t("to_wallet")}</Text>
          <View className="flex-row flex-wrap gap-3">
            {wallets.map((wallet) =>
              renderWalletChip(
                wallet,
                targetWalletId === wallet.id,
                () => setTargetWalletId(wallet.id),
                wallet.id === selectedWalletId,
              ),
            )}
          </View>
        </View>
      )}
    </>
  );
};
