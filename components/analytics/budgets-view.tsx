import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { BudgetCard } from "@/components/budgets/budget-card";
import { BudgetSheet } from "@/components/budgets/budget-sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useSettingsStore } from "@/store/useSettingsStore";

export const BudgetsView = () => {
  const { t } = useTranslation();
  const budgets = useBudgetStore((state) => state.budgets);
  const fetchBudgets = useBudgetStore((state) => state.fetchBudgets);
  const setEditingBudget = useBudgetStore((state) => state.setEditingBudget);
  const budgetError = useBudgetStore((state) => state.error);
  const language = useSettingsStore((state) => state.language);
  const foregroundColor = useThemeColor("--foreground");
  const sheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    fetchBudgets();
  }, [fetchBudgets]);
  const currentMonth = new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <View className="flex-1 bg-background text-foreground">
      <View className="p-4 mb-4">
        <Text variant="h3" className="mb-3 font-bold">
          {t("budgets_for_month", { month: currentMonth })}
        </Text>
        <Text variant="p" className="text-muted-foreground text-wrap">
          {t("budgets_subtitle")}
        </Text>
      </View>

      <ScrollView className="p-4">
        {budgetError ? (
          <View className="flex-row items-center justify-between px-4 py-2 mb-4 rounded-xl bg-destructive/10">
            <Text className="text-sm text-destructive">{t("error_load_budgets")}</Text>
            <Button variant="outline" size="sm" onPress={fetchBudgets}>
              {t("onboarding_retry")}
            </Button>
          </View>
        ) : null}
        <View className="">
          {budgets.length === 0 && (
            <Text variant="p" className="text-center text-muted-foreground text-wrap">
              {t("no_budgets_found")}
            </Text>
          )}
        </View>
        <View className="mb-4 space-y-2">
          {budgets.map((budget, index) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={budget.categoryName ?? undefined}
              onPress={() => {
                setEditingBudget(budget);
                sheetRef.current?.present();
              }}
              className="active:opacity-80"
            >
              <BudgetCard
                budget={{
                  name: budget.categoryName!,
                  category: budget.categoryName!,
                  spent: budget.totalSpent!,
                  total: budget.amount,
                  icon: budget.categoryIcon as IoniconsIconName,
                }}
              />
            </Pressable>
          ))}
        </View>
        <Button
          variant="outline"
          textClassName="font-semibold"
          icon={<Ionicons name="add" size={18} color={foregroundColor} />}
          onPress={() => {
            setEditingBudget(null);
            sheetRef.current?.present();
          }}
        >
          {t("create_new_budget")}
        </Button>
      </ScrollView>

      <BudgetSheet ref={sheetRef} />
    </View>
  );
};
