import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/text";
import type { TransactionType } from "@/hooks/useTransactionForm";

interface Wallet {
  id: string;
  name: string;
  icon: string;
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
  return (
    <>
      <View className="px-4 py-4">
        <Text className="mb-3 text-sm font-semibold text-muted-foreground">
          {transactionType === "transfer" ? t("from_wallet") : t("wallet")}
        </Text>
        <View className="flex-row flex-wrap gap-3">
          {wallets.map((wallet) => (
            <Pressable
              key={wallet.id}
              onPress={() => setSelectedWalletId(wallet.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedWalletId === wallet.id }}
              className={`flex-row items-center min-h-11 px-4 py-2 rounded-xl border ${
                selectedWalletId === wallet.id
                  ? "bg-primary/15 border-primary"
                  : "bg-card border-border"
              }`}
            >
              <Text
                className={`mr-2 ${
                  selectedWalletId === wallet.id ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <Ionicons name={wallet.icon as IoniconsIconName} size={18} color="currentColor" />
              </Text>
              <Text
                className={`font-medium ${
                  selectedWalletId === wallet.id ? "text-primary" : "text-foreground"
                }`}
              >
                {wallet.name}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {transactionType === "transfer" && (
        <View className="px-4 pb-4">
          <Text className="mb-3 text-sm font-semibold text-muted-foreground">{t("to_wallet")}</Text>
          <View className="flex-row flex-wrap gap-3">
            {wallets.map((wallet) => (
              <Pressable
                key={`target-${wallet.id}`}
                onPress={() => setTargetWalletId(wallet.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: targetWalletId === wallet.id }}
                className={`flex-row items-center min-h-11 px-4 py-2 rounded-xl border ${
                  targetWalletId === wallet.id
                    ? "bg-primary/15 border-primary"
                    : "bg-card border-border"
                }`}
              >
                <Text
                  className={`mr-2 ${
                    targetWalletId === wallet.id ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Ionicons name={wallet.icon as IoniconsIconName} size={18} color="currentColor" />
                </Text>
                <Text
                  className={`font-medium ${
                    targetWalletId === wallet.id ? "text-primary" : "text-foreground"
                  }`}
                >
                  {wallet.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </>
  );
};
