import { BottomSheetModal, BottomSheetScrollView, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { useCategoryStore } from "@/store/useCategoryStore";
import { type TransactionFilters, useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

export const TransactionFilterSheet = forwardRef<BottomSheetModal>((_, ref) => {
  const { t } = useTranslation();
  const { dismiss } = useBottomSheetModal();
  const sheetRef = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => sheetRef.current as BottomSheetModal);
  useBottomSheetBackHandler(sheetRef);
  const foregroundColor = useThemeColor("--foreground");

  const filters = useTransactionStore((state) => state.filters);
  const setFilters = useTransactionStore((state) => state.setFilters);

  const wallets = useWalletStore((state) => state.wallets);
  const categories = useCategoryStore((state) => state.categories);

  const [localFilters, setLocalFilters] = useState<TransactionFilters>(filters);

  // Sync local state when external filters change (or sheet opens)
  useEffect(() => {
    setLocalFilters(filters);
  }, [filters]);

  const transactionTypeOptions = [
    { label: t("all_types"), value: "" },
    { label: t("expense"), value: "expense" },
    { label: t("income"), value: "income" },
    { label: t("transfer"), value: "transfer" },
  ];

  const walletOptions = [
    { label: t("all_wallets"), value: "" },
    ...wallets.map((w) => ({ label: w.name, value: w.id })),
  ];

  // If a type is selected, only show categories of that type
  const categoryOptions = [
    { label: t("all_categories"), value: "" },
    ...categories
      .filter((c) =>
        !localFilters.type || localFilters.type === "transfer"
          ? true
          : c.type === localFilters.type,
      )
      .map((c) => ({ label: c.name, value: c.id })),
  ];

  const handleApply = () => {
    setFilters(localFilters);
    dismiss();
  };

  const handleReset = () => {
    setLocalFilters({});
    setFilters({});
    dismiss();
  };

  return (
    <BottomSheet
      ref={sheetRef}
      snapPoints={["60%"]}
      enableDynamicSizing={false}
      enablePanDownToClose
    >
      <View className="flex-row items-center justify-between px-4 pt-2 pb-3 border-b border-border">
        <Text variant="h3" className="font-semibold">
          {t("filter_transactions")}
        </Text>
        <Pressable
          onPress={() => dismiss()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          className="p-2.5 rounded-full active:bg-muted"
        >
          <Ionicons name="close" size={24} color={foregroundColor} />
        </Pressable>
      </View>

      <BottomSheetScrollView className="flex-1 px-4 py-4" keyboardShouldPersistTaps="handled">
        <View className="pb-8 space-y-6">
          <View className="z-50 space-y-2">
            <Text className="text-sm font-medium">{t("filter_type")}</Text>
            <Select
              label="Transaction type"
              value={localFilters.type || ""}
              onValueChange={(val) =>
                setLocalFilters({
                  ...localFilters,
                  type: (val || undefined) as any,
                  categoryId: undefined,
                })
              }
              options={transactionTypeOptions}
              className="w-full h-12 bg-card border-border"
            />
          </View>

          <View className="z-40 space-y-2">
            <Text className="text-sm font-medium">{t("wallet")}</Text>
            <Select
              label="Wallet"
              value={localFilters.walletId || ""}
              onValueChange={(val) =>
                setLocalFilters({ ...localFilters, walletId: val || undefined })
              }
              options={walletOptions}
              className="w-full h-12 bg-card border-border"
            />
          </View>

          {localFilters.type !== "transfer" && (
            <View className="z-30 space-y-2">
              <Text className="text-sm font-medium">{t("category")}</Text>
              <Select
                label="Category"
                value={localFilters.categoryId || ""}
                onValueChange={(val) =>
                  setLocalFilters({ ...localFilters, categoryId: val || undefined })
                }
                options={categoryOptions}
                className="w-full h-12 bg-card border-border"
              />
            </View>
          )}
        </View>
      </BottomSheetScrollView>

      <View className="flex-row gap-3 p-4 border-t border-border bg-card pb-8">
        <Button
          variant="outline"
          size="lg"
          className="flex-1 h-14"
          textClassName="text-lg font-semibold"
          onPress={handleReset}
        >
          {t("reset_filters")}
        </Button>
        <Button
          size="lg"
          className="flex-1 h-14"
          textClassName="text-lg font-semibold text-primary-foreground"
          onPress={handleApply}
        >
          {t("apply")}
        </Button>
      </View>
    </BottomSheet>
  );
});

TransactionFilterSheet.displayName = "TransactionFilterSheet";
