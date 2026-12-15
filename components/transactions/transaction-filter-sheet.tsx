import { BottomSheetModal, BottomSheetScrollView, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import type { DateRangeValue } from "@/components/shared/date-field";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { type TransactionFilters, useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

interface FilterOption {
  label: string;
  value: string;
}

interface FilterRadioGroupProps {
  title: string;
  options: FilterOption[];
  value: string;
  onSelect: (value: string) => void;
}

const FilterRadioGroup = ({ title, options, value, onSelect }: FilterRadioGroupProps) => {
  const primaryColor = useThemeColor("--primary");

  return (
    <View>
      <Text className="text-sm font-medium text-muted-foreground mb-1">{title}</Text>
      <View>
        {options.map((option, index) => {
          const isSelected = option.value === value;
          return (
            <Pressable
              key={`${option.value}-${index}`}
              onPress={() => onSelect(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={option.label}
              className="flex-row items-center justify-between min-h-12 px-2 active:bg-muted"
            >
              <Text variant="p" className={isSelected ? "font-semibold" : ""} numberOfLines={1}>
                {option.label}
              </Text>
              {isSelected ? <Ionicons name="checkmark" size={20} color={primaryColor} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export interface TransactionFilterSheetProps {
  onRequestRangePicker?: (
    current: DateRangeValue,
    onPick: (range: DateRangeValue | null) => void,
  ) => void;
}

export const TransactionFilterSheet = forwardRef<BottomSheetModal, TransactionFilterSheetProps>(
  ({ onRequestRangePicker }, ref) => {
    const { t } = useTranslation();
    const { dismiss } = useBottomSheetModal();
    const sheetRef = useRef<BottomSheetModal>(null);
    useImperativeHandle(ref, () => sheetRef.current as BottomSheetModal);
    useBottomSheetBackHandler(sheetRef);
    const foregroundColor = useThemeColor("--foreground");
    const language = useSettingsStore((s) => s.language);
    const rangeLocale = language === "id" ? "id-ID" : "en-US";

    const filters = useTransactionStore((state) => state.filters);
    const setFilters = useTransactionStore((state) => state.setFilters);

    const wallets = useWalletStore((state) => state.wallets);
    const categories = useCategoryStore((state) => state.categories);

    const [localFilters, setLocalFilters] = useState<TransactionFilters>(filters);

    // Sync local state when external filters change (or sheet opens)
    useEffect(() => {
      setLocalFilters(filters);
    }, [filters]);

    const transactionTypeOptions: FilterOption[] = [
      { label: t("all_types"), value: "" },
      { label: t("expense"), value: "expense" },
      { label: t("income"), value: "income" },
      { label: t("transfer"), value: "transfer" },
    ];

    const walletOptions: FilterOption[] = [
      { label: t("all_wallets"), value: "" },
      ...wallets.map((w) => ({ label: w.name, value: w.id })),
    ];

    // If a type is selected, only show categories of that type
    const categoryOptions: FilterOption[] = [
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
        snapPoints={["70%"]}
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
          <View className="pb-8 gap-6">
            <FilterRadioGroup
              title={t("filter_type")}
              options={transactionTypeOptions}
              value={localFilters.type || ""}
              onSelect={(val) =>
                setLocalFilters({
                  ...localFilters,
                  type: (val || undefined) as TransactionFilters["type"],
                  categoryId: undefined,
                })
              }
            />

            <View>
              <Text className="text-sm font-medium text-muted-foreground mb-2">
                {t("date_range")}
              </Text>
              <Pressable
                onPress={() =>
                  onRequestRangePicker?.(
                    {
                      start: localFilters.dateFrom ?? null,
                      end: localFilters.dateTo ?? null,
                    },
                    (range) =>
                      setLocalFilters((prev) => ({
                        ...prev,
                        dateFrom: range?.start ?? undefined,
                        dateTo: range?.end ?? undefined,
                      })),
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={t("date_range")}
                className="flex-row items-center justify-between min-h-11 px-3 rounded-lg border border-input bg-background active:opacity-70"
              >
                <Text variant="p" className="text-sm font-medium flex-1 min-w-0" numberOfLines={1}>
                  {localFilters.dateFrom && localFilters.dateTo
                    ? `${localFilters.dateFrom.toLocaleDateString(rangeLocale, { day: "numeric", month: "short", year: "numeric" })} – ${localFilters.dateTo.toLocaleDateString(rangeLocale, { day: "numeric", month: "short", year: "numeric" })}`
                    : t("preset_all_dates")}
                </Text>
                <Ionicons name="calendar-outline" size={16} color={foregroundColor} />
              </Pressable>
            </View>

            <FilterRadioGroup
              title={t("wallet")}
              options={walletOptions}
              value={localFilters.walletId || ""}
              onSelect={(val) => setLocalFilters({ ...localFilters, walletId: val || undefined })}
            />

            {localFilters.type !== "transfer" && (
              <FilterRadioGroup
                title={t("category")}
                options={categoryOptions}
                value={localFilters.categoryId || ""}
                onSelect={(val) =>
                  setLocalFilters({ ...localFilters, categoryId: val || undefined })
                }
              />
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
  },
);

TransactionFilterSheet.displayName = "TransactionFilterSheet";
