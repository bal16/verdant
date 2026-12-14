import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { Pressable, ScrollView, View } from "react-native";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/services/transaction.service";
import type { Wallet } from "@/services/wallet.service";
import { AreaChart } from "@/components/ui/area-chart";
import { Card, CardContent } from "@/components/ui/card";
import { Text } from "@/components/ui/text";

export interface UnifiedBalanceCardProps {
  balance: number;
  transactions: Transaction[];
  wallets: Wallet[];
  selectedWalletId: string | null;
  onSelectWallet: (id: string | null) => void;
  isBalanceHidden: boolean;
  toggleBalanceHidden: () => void;
}

export const UnifiedBalanceCard = ({
  balance,
  transactions,
  wallets,
  selectedWalletId,
  onSelectWallet,
  isBalanceHidden,
  toggleBalanceHidden,
}: UnifiedBalanceCardProps) => {
  const formatCurrency = useCurrencyFormatter();
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");
  const placehoderData = [
    { label: "Start", value: 0 },
    { label: "1", value: 305 },
    { label: "2", value: 237 },
    { label: "End", value: 173 },
  ];

  const transactionData = transactions.map((transaction) => ({
    label: transaction.transactionDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    value: transaction.amount,
  }));

  const data =
    transactions.length > 0 ? [{ ...placehoderData[0] }, ...transactionData] : placehoderData;

  return (
    <Card className="mb-2 overflow-hidden border border-white/5 bg-card">
      <CardContent className="p-0">
        {/* Top Section: Balance */}
        <View className="p-4 pb-2">
          <View className="flex-row items-center justify-between mb-2">
            <Text variant="small" className="font-medium text-muted-foreground">
              {selectedWalletId
                ? `${wallets.find((w) => w.id === selectedWalletId)?.name || "Wallet"} balance`
                : "Total balance"}
            </Text>
            <Pressable
              onPress={toggleBalanceHidden}
              className="p-1 -mr-1 rounded-full active:bg-white/10"
            >
              <Ionicons
                name={isBalanceHidden ? "eye-off-outline" : "eye-outline"}
                size={20}
                color={mutedColor}
              />
            </Pressable>
          </View>
          <Text
            variant="h2"
            className="text-4xl font-bold"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {isBalanceHidden ? "********" : formatCurrency(balance)}
          </Text>
          <AreaChart
            data={data}
            color={primaryColor}
            fillOpacity={0.6}
            showGrid={false}
            height={70}
            className="mt-2"
          />
        </View>

        {/* Divider */}
        <View className="h-[1px] bg-border mx-4" />

        {/* Bottom Section: Wallet Chips */}
        <View className="py-3">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {wallets.length === 0 && (
              <Text className="text-sm text-muted-foreground">No wallets found</Text>
            )}
            {wallets.map((wallet) => {
              const isSelected = selectedWalletId === wallet.id;
              return (
                <Pressable
                  key={wallet.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSelectWallet(isSelected ? null : wallet.id);
                  }}
                  className={cn(
                    "flex-row items-center gap-2 px-3 py-1.5 rounded-full border",
                    isSelected ? "bg-primary/15 border-primary" : "bg-muted/40 border-border",
                  )}
                >
                  <Ionicons
                    name={(wallet.icon as IoniconsIconName) || "wallet-outline"}
                    size={16}
                    color={isSelected ? primaryColor : mutedColor}
                  />
                  <View>
                    <Text
                      className={cn(
                        "text-sm font-medium leading-none",
                        isSelected ? "text-primary" : "text-foreground",
                      )}
                    >
                      {wallet.name}
                    </Text>
                    <Text
                      className={cn(
                        "text-xs mt-1 leading-none font-bold",
                        isSelected ? "text-primary" : "text-primary",
                      )}
                    >
                      {formatCurrency(wallet.balance)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </CardContent>
    </Card>
  );
};
