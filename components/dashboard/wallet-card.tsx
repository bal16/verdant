import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import type { Wallet } from "@/services/wallet.service";
import { Text } from "@/components/ui/text";

export interface WalletCardProps {
  wallet: Wallet;
}

export const WalletCard = ({ wallet }: WalletCardProps) => {
  const formatCurrency = useCurrencyFormatter();

  return (
    <View className="flex items-center justify-center min-w-[120px] py-3 px-4 mr-4 border rounded-xl border-border bg-card">
      <View className="p-3 mb-2 rounded-lg bg-muted-foreground/10">
        <Text className="font-semibold">
          <Ionicons name={wallet.icon as IoniconsIconName} size={24} color="currentColor" />
        </Text>
      </View>
      <Text variant="p" className="font-medium">
        {wallet.name}
      </Text>
      <Text className="text-sm font-bold text-primary mt-1">{formatCurrency(wallet.balance)}</Text>
    </View>
  );
};
