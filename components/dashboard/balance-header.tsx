import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { cn } from "@/lib/utils";
import type { Wallet } from "@/services/wallet.service";
import { AnimatedPressable } from "@/components/shared/animated-pressable";
import { Text } from "@/components/ui/text";

export interface BalanceHeaderProps {
  balance: number;
  wallets: Wallet[];
  selectedWalletId: string | null;
  onSelectWallet: (id: string | null) => void;
  onManageWallets?: () => void;
  isBalanceHidden: boolean;
  toggleBalanceHidden: () => void;
}

// Flat balance block on the page background. Wallet chips below the number
// act as a filter for the transactions list, not as part of the balance.
export const BalanceHeader = ({
  balance,
  wallets,
  selectedWalletId,
  onSelectWallet,
  onManageWallets,
  isBalanceHidden,
  toggleBalanceHidden,
}: BalanceHeaderProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const [chipLayoutWidth, setChipLayoutWidth] = useState(0);
  const [chipContentWidth, setChipContentWidth] = useState(0);
  const [chipScrollOffset, setChipScrollOffset] = useState(0);
  const canScrollChipsRight = chipScrollOffset + chipLayoutWidth < chipContentWidth - 4;

  const backgroundColor = useThemeColor("--background");
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  return (
    <View className="px-2 pt-4">
      <View className="flex-row items-center justify-between mb-2">
        <Text variant="small" className="font-medium text-muted-foreground">
          {selectedWalletId
            ? t("wallet_balance", {
                name: wallets.find((w) => w.id === selectedWalletId)?.name || "",
              })
            : t("total_balance")}
        </Text>
        <AnimatedPressable
          onPress={toggleBalanceHidden}
          pressScale={0.9}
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
        </AnimatedPressable>
      </View>
      <Text
        variant="h2"
        className="text-4xl font-bold"
        style={{ fontVariant: ["tabular-nums"] }}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {isBalanceHidden ? "********" : formatCurrency(balance)}
      </Text>

      <View className="relative mt-4 mb-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
          onLayout={(event) => setChipLayoutWidth(event.nativeEvent.layout.width)}
          onContentSizeChange={(width) => setChipContentWidth(width)}
          onScroll={(event) => setChipScrollOffset(event.nativeEvent.contentOffset.x)}
          scrollEventThrottle={16}
        >
          {wallets.length === 0 && (
            <Text className="text-sm text-muted-foreground">{t("no_wallets_found")}</Text>
          )}
          <AnimatedPressable
            onPress={() => {
              Haptics.selectionAsync();
              onSelectWallet(null);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: selectedWalletId === null }}
            accessibilityLabel={t("all_wallets")}
            className={cn(
              "flex-row items-center min-h-11 gap-1.5 px-3.5 rounded-full border",
              selectedWalletId === null ? "bg-primary/15 border-primary" : "bg-card border-border",
            )}
          >
            <Text
              className={cn(
                "text-sm font-semibold",
                selectedWalletId === null ? "text-primary" : "text-foreground",
              )}
            >
              {t("all_wallets")}
            </Text>
            {selectedWalletId === null ? (
              <Ionicons name="checkmark" size={16} color={primaryColor} />
            ) : null}
          </AnimatedPressable>
          {wallets.map((wallet) => {
            const isSelected = selectedWalletId === wallet.id;
            return (
              <AnimatedPressable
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
                  isSelected ? "bg-primary/15 border-primary" : "bg-card border-border",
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
                      "text-sm font-medium leading-5",
                      isSelected ? "text-primary" : "text-foreground",
                    )}
                    numberOfLines={1}
                  >
                    {wallet.name}
                  </Text>
                  <Text
                    className={cn(
                      "text-xs leading-4 font-bold",
                      isSelected ? "text-primary" : "text-muted-foreground",
                    )}
                    style={{ fontVariant: ["tabular-nums"] }}
                    numberOfLines={1}
                  >
                    {isBalanceHidden ? "********" : formatCurrency(wallet.balance)}
                  </Text>
                </View>
                {isSelected ? <Ionicons name="checkmark" size={16} color={primaryColor} /> : null}
              </AnimatedPressable>
            );
          })}
          {onManageWallets ? (
            <AnimatedPressable
              onPress={onManageWallets}
              accessibilityRole="button"
              accessibilityLabel={t("manage_wallets")}
              className="flex-row items-center gap-2 px-3 min-h-11 rounded-full border border-dashed border-muted-foreground/50"
            >
              <Ionicons name="add" size={16} color={mutedColor} />
              <Text className="text-sm font-medium text-muted-foreground">
                {t("manage_wallets")}
              </Text>
            </AnimatedPressable>
          ) : null}
        </ScrollView>
        {canScrollChipsRight ? (
          <Svg
            width={36}
            height={56}
            pointerEvents="none"
            style={{ position: "absolute", right: 0, top: 0 }}
          >
            <Defs>
              <LinearGradient id="walletChipFade" x1="0" x2="1" y1="0" y2="0">
                <Stop offset="0" stopColor={backgroundColor} stopOpacity={0} />
                <Stop offset="1" stopColor={backgroundColor} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="36" height="56" fill="url(#walletChipFade)" />
          </Svg>
        ) : null}
      </View>
    </View>
  );
};
