import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useTranslation } from "react-i18next";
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
  onManageWallets?: () => void;
  isBalanceHidden: boolean;
  toggleBalanceHidden: () => void;
}

export const UnifiedBalanceCard = ({
  balance,
  transactions,
  wallets,
  selectedWalletId,
  onSelectWallet,
  onManageWallets,
  isBalanceHidden,
  toggleBalanceHidden,
}: UnifiedBalanceCardProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  const data = transactions.map((transaction) => ({
    label: transaction.transactionDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    value: transaction.amount,
  }));

  return (
    <Card className="mb-2 overflow-hidden border border-border bg-card">
      <CardContent className="p-0">
        {/* Top Section: Balance */}
        <View className="p-4 pb-2">
          <View className="flex-row items-center justify-between mb-2">
            <Text variant="small" className="font-medium text-muted-foreground">
              {selectedWalletId
                ? t("wallet_balance", {
                    name: wallets.find((w) => w.id === selectedWalletId)?.name || "",
                  })
                : t("total_balance")}
            </Text>
            <Pressable
              onPress={toggleBalanceHidden}
              accessibilityRole="button"
              accessibilityLabel={isBalanceHidden ? t("show_balance") : t("hide_balance")}
              accessibilityState={{ selected: isBalanceHidden }}
              className="-mr-3 rounded-full p-3 active:bg-muted"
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
          {transactions.length > 0 ? (
            <AreaChart
              data={data}
              color={primaryColor}
              fillOpacity={0.6}
              showGrid={false}
              height={70}
              className="mt-2"
              accessibilityLabel={t("activity_chart_label")}
            />
          ) : (
            <View className="mt-2 h-[70px] items-center justify-center">
              <Text variant="small" className="text-muted-foreground">
                {t("no_activity_chart")}
              </Text>
            </View>
          )}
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
              <Text className="text-sm text-muted-foreground">{t("no_wallets_found")}</Text>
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
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={wallet.name}
                  className={cn(
                    "flex-row items-center min-h-11 gap-2 px-3 py-1.5 rounded-full border",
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
                        "text-sm font-medium",
                        isSelected ? "text-primary" : "text-foreground",
                      )}
                    >
                      {wallet.name}
                    </Text>
                    <Text
                      className={cn(
                        "text-xs mt-1 font-bold",
                        isSelected ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {isBalanceHidden ? "********" : formatCurrency(wallet.balance)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            {onManageWallets ? (
              <Pressable
                onPress={onManageWallets}
                accessibilityRole="button"
                accessibilityLabel={t("manage_wallets")}
                className="flex-row items-center gap-2 px-3 min-h-11 rounded-full border border-dashed border-muted-foreground/50"
              >
                <Ionicons name="add" size={16} color={mutedColor} />
                <Text className="text-sm font-medium text-muted-foreground">
                  {t("manage_wallets")}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </CardContent>
    </Card>
  );
};
