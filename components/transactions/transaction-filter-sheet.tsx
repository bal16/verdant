import { BottomSheetModal, BottomSheetScrollView, useBottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { DateRangeValue } from "@/components/shared/date-field";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { cn } from "@/lib/utils";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { type TransactionFilters, useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

interface FilterOption {
  label: string;
  value: string;
}

type AccordionKey = "type" | "wallet" | "category";

interface FilterAccordionProps {
  title: string;
  summary: string;
  isOpen: boolean;
  onToggle: () => void;
  options: FilterOption[];
  value: string;
  onSelect: (value: string) => void;
}

const FilterAccordion = ({
  title,
  summary,
  isOpen,
  onToggle,
  options,
  value,
  onSelect,
}: FilterAccordionProps) => {
  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");

  return (
    <View className="border-t border-border">
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={title}
        className="min-h-12 flex-row items-center gap-2.5 px-2 py-2.5 active:bg-muted"
      >
        <Text className="text-sm font-medium text-muted-foreground">{title}</Text>
        <Text className="ml-auto flex-1 text-right text-sm text-muted-foreground" numberOfLines={1}>
          {summary}
        </Text>
        <View style={{ transform: [{ rotate: isOpen ? "180deg" : "0deg" }] }}>
          <Ionicons name="chevron-down" size={16} color={mutedColor} />
        </View>
      </Pressable>

      {isOpen ? (
        <View className="pb-1">
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <Pressable
                key={`${option.value}-${index}`}
                onPress={() => onSelect(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={option.label}
                className={cn(
                  "min-h-12 flex-row items-center justify-between px-2 active:bg-muted",
                  index < options.length - 1 && "border-b border-border",
                )}
              >
                <Text variant="p" className={isSelected ? "font-semibold" : ""} numberOfLines={1}>
                  {option.label}
                </Text>
                {isSelected ? <Ionicons name="checkmark" size={20} color={primaryColor} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
};

export interface TransactionFilterSheetProps {
  onRequestRangePicker?: (
    current: DateRangeValue,
    onPick: (range: DateRangeValue | null) => void,
  ) => void;
  /** Stacked-behind peek while the range picker is presented above. */
  isRangePickerOpen?: boolean;
}

export const TransactionFilterSheet = forwardRef<BottomSheetModal, TransactionFilterSheetProps>(
  ({ onRequestRangePicker, isRangePickerOpen = false }, ref) => {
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
    const [openAccordion, setOpenAccordion] = useState<AccordionKey | null>(null);

    // Dynamic sizing derives the sheet height from the scroll content, so the
    // header and footer live inside the scroll view and are counted in it;
    // maxDynamicContentSize caps the sheet at 85% of the screen height.
    const { height: windowHeight } = useWindowDimensions();
    const maxDynamicContentSize = Math.floor(windowHeight * 0.85);

    // Peek transform: while the range sheet stacks above, this sheet scales
    // down and dims; popping back animates it to full size again.
    const peekScale = useSharedValue(1);
    const peekTranslateY = useSharedValue(0);
    const peekOpacity = useSharedValue(1);
    useEffect(() => {
      const timing = { duration: 220, easing: Easing.out(Easing.ease) };
      peekScale.value = withTiming(isRangePickerOpen ? 0.94 : 1, timing);
      peekTranslateY.value = withTiming(isRangePickerOpen ? -10 : 0, timing);
      peekOpacity.value = withTiming(isRangePickerOpen ? 0.7 : 1, timing);
    }, [isRangePickerOpen, peekOpacity, peekScale, peekTranslateY]);
    const peekStyle = useAnimatedStyle(() => ({
      flex: 1,
      transform: [{ translateY: peekTranslateY.value }, { scale: peekScale.value }],
      opacity: peekOpacity.value,
    }));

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

    const typeSummary =
      transactionTypeOptions.find((option) => option.value === (localFilters.type || ""))?.label ??
      t("all_types");
    const walletSummary =
      walletOptions.find((option) => option.value === (localFilters.walletId || ""))?.label ??
      t("all_wallets");
    const categorySummary =
      categoryOptions.find((option) => option.value === (localFilters.categoryId || ""))?.label ??
      t("all_categories");

    const toggleAccordion = (key: AccordionKey) =>
      setOpenAccordion((current) => (current === key ? null : key));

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
        snapPoints={["85%"]}
        maxDynamicContentSize={maxDynamicContentSize}
        stackBehavior="push"
        enablePanDownToClose
      >
        <Animated.View style={peekStyle}>
          <BottomSheetScrollView className="flex-1 px-4 py-2" keyboardShouldPersistTaps="handled">
            <View className="flex-row items-center justify-between pt-2 pb-3 border-b border-border">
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

            <View className="pb-6">
              <FilterAccordion
                title={t("filter_type")}
                summary={typeSummary}
                isOpen={openAccordion === "type"}
                onToggle={() => toggleAccordion("type")}
                options={transactionTypeOptions}
                value={localFilters.type || ""}
                onSelect={(val) => {
                  setLocalFilters({
                    ...localFilters,
                    type: (val || undefined) as TransactionFilters["type"],
                    categoryId: undefined,
                  });
                  setOpenAccordion(null);
                }}
              />

              <View className="border-t border-border px-2 pt-3 pb-3">
                <Text className="pb-1.5 text-sm font-medium text-muted-foreground">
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
                  <Text
                    variant="p"
                    className="flex-1 text-sm font-medium min-w-0"
                    numberOfLines={1}
                  >
                    {localFilters.dateFrom && localFilters.dateTo
                      ? `${localFilters.dateFrom.toLocaleDateString(rangeLocale, { day: "numeric", month: "short", year: "numeric" })} – ${localFilters.dateTo.toLocaleDateString(rangeLocale, { day: "numeric", month: "short", year: "numeric" })}`
                      : t("preset_all_dates")}
                  </Text>
                  <Ionicons name="calendar-outline" size={16} color={foregroundColor} />
                </Pressable>
              </View>

              <FilterAccordion
                title={t("wallet")}
                summary={walletSummary}
                isOpen={openAccordion === "wallet"}
                onToggle={() => toggleAccordion("wallet")}
                options={walletOptions}
                value={localFilters.walletId || ""}
                onSelect={(val) => {
                  setLocalFilters({ ...localFilters, walletId: val || undefined });
                  setOpenAccordion(null);
                }}
              />

              {localFilters.type !== "transfer" && (
                <FilterAccordion
                  title={t("category")}
                  summary={categorySummary}
                  isOpen={openAccordion === "category"}
                  onToggle={() => toggleAccordion("category")}
                  options={categoryOptions}
                  value={localFilters.categoryId || ""}
                  onSelect={(val) => {
                    setLocalFilters({ ...localFilters, categoryId: val || undefined });
                    setOpenAccordion(null);
                  }}
                />
              )}
            </View>
            <View className="flex-row gap-3 border-t border-border bg-card pt-4 pb-8">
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
          </BottomSheetScrollView>
        </Animated.View>
      </BottomSheet>
    );
  },
);

TransactionFilterSheet.displayName = "TransactionFilterSheet";
