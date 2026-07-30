import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { WalletSheet } from "@/components/wallets/wallet-sheet";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { useWalletStore } from "@/store/useWalletStore";

export default function WalletsScreen() {
  const formatCurrency = useCurrencyFormatter();
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const setEditingWallet = useWalletStore((state) => state.setEditingWallet);
  const sheetRef = useRef<BottomSheetModal>(null);
  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  useEffect(() => {
    fetchWallets();
  }, [fetchWallets]);

  return (
    <View className="flex-1 bg-background pt-2">
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="p-2 -ml-2 rounded-full active:bg-muted"
          >
            <Ionicons name="arrow-back" size={24} color={foregroundColor} />
          </Pressable>
          <Text variant="h3" className="font-bold">
            Manage Wallets
          </Text>
        </View>
        <Button
          variant="ghost"
          size="icon"
          icon={<Ionicons name="add" size={24} color={foregroundColor} />}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setEditingWallet(null);
            sheetRef.current?.present();
          }}
        />
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 24 }}>
        {wallets.length === 0 && (
          <Text className="text-center text-muted-foreground mt-10">No wallets found.</Text>
        )}
        <View className="space-y-3 gap-3">
          {wallets.map((wallet) => (
            <Pressable
              key={wallet.id}
              className="flex-row items-center justify-between p-4 border rounded-2xl border-white/5 bg-card active:scale-[0.98] active:bg-white/5"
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
                    {wallet.type}
                  </Text>
                </View>
              </View>
              <View className="items-end gap-1">
                <Text
                  variant="p"
                  className="font-semibold text-lg"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {formatCurrency(wallet.balance)}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={mutedColor} />
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <WalletSheet ref={sheetRef} />
    </View>
  );
}
