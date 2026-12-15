import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { FlatList } from "react-native-gesture-handler";
import { BudgetsView } from "@/components/analytics/budgets-view";
import { TrendChart } from "@/components/analytics/trend-chart";
import { WeekdayChart } from "@/components/analytics/weekday-chart";
import { CategoryCard } from "@/components/analytics/category-card";
import { EmptyState } from "@/components/shared/empty-state";
import { MonthNavigator } from "@/components/shared/month-navigator";
import { Button } from "@/components/ui/button";
import { PieChart } from "@/components/ui/pie-chart";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { createLogger } from "@/lib/logger";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { getTransactionsByMonth } from "@/services/transaction.service";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

const logger = createLogger("AnalyticsScreen");

export default function Analytics() {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);
  const selectedMonth = useCategoryStore((state) => state.selectedMonth);
  const selectedYear = useCategoryStore((state) => state.selectedYear);
  const setSelectedDate = useCategoryStore((state) => state.setSelectedDate);
  const categoryError = useCategoryStore((state) => state.error);
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const setFilters = useTransactionStore((state) => state.setFilters);
  const setTransactionMonth = useTransactionStore((state) => state.setMonth);
  const router = useRouter();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [previousTotals, setPreviousTotals] = useState({ income: 0, expense: 0 });

  useEffect(() => {
    try {
      const rows = getTransactionsByMonth(new Date(selectedYear, selectedMonth - 1, 1));
      setPreviousTotals({
        income: rows.filter((r) => r.type === "income").reduce((sum, r) => sum + r.amount, 0),
        expense: rows.filter((r) => r.type === "expense").reduce((sum, r) => sum + r.amount, 0),
      });
    } catch (error) {
      logger.error("Failed to load previous month totals", { err: error, cause: error });
      setPreviousTotals({ income: 0, expense: 0 });
    }
  }, [selectedMonth, selectedYear]);

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [fetchCategories]),
  );

  // const monthName = new Date(selectedYear, selectedMonth).toLocaleString('default', { month: 'long' });

  const filteredCategories =
    categories?.filter((c) => c.type === "expense" && (c.totalAmount || 0) > 0) || [];

  const data = filteredCategories.map((category) => ({
    name: category.name,
    value: category.totalAmount || 0,
    color: category.color,
  }));

  const monthlyExpense = filteredCategories.reduce((acc, c) => acc + (c.totalAmount || 0), 0);

  const monthlyIncome = (categories || [])
    .filter((c) => c.type === "income")
    .reduce((acc, c) => acc + (c.totalAmount || 0), 0);

  const netCashflow = monthlyIncome - monthlyExpense;
  const formatSignedAmount = (amount: number) =>
    `${amount < 0 ? "-" : "+"}${formatCurrency(Math.abs(amount))}`;

  const percentChange = (current: number, previous: number) => {
    if (previous <= 0) return null;
    const pct = ((current - previous) / previous) * 100;
    return { text: `${pct >= 0 ? "+" : ""}${pct.toFixed(0)}%`, up: pct >= 0 };
  };
  const incomeChange = percentChange(monthlyIncome, previousTotals.income);
  const expenseChange = percentChange(monthlyExpense, previousTotals.expense);
  const previousNet = previousTotals.income - previousTotals.expense;
  const netChange = percentChange(netCashflow, previousNet);
  const hasPreviousComparison = Boolean(incomeChange || expenseChange || netChange);

  const changeSubtext = (change: { text: string; up: boolean } | null) =>
    change && !isBalanceHidden ? (
      <Text
        variant="small"
        className="text-muted-foreground mt-0.5"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        <Ionicons
          name={change.up ? "trending-up-outline" : "trending-down-outline"}
          size={12}
          color="currentColor"
        />{" "}
        {change.text}
      </Text>
    ) : null;

  const handleCategoryPress = (categoryId: string) => {
    if (selectedCategoryId !== categoryId) {
      setSelectedCategoryId(categoryId);
      return;
    }
    setFilters({ categoryId });
    setTransactionMonth(new Date(selectedYear, selectedMonth, 1));
    router.push("/transactions");
  };

  const selectedCategory = filteredCategories.find((c) => c.id === selectedCategoryId) ?? null;
  const selectedIndex = selectedCategory
    ? filteredCategories.findIndex((c) => c.id === selectedCategory.id)
    : null;

  return (
    <View className="flex-1 pt-4 bg-background text-foreground">
      <View className="px-4 mb-4">
        <Text variant="h3" className="font-bold">
          {t("tab_analytics")}
        </Text>
      </View>

      <Tabs defaultValue="trends" className="flex-col flex-1 w-full">
        <View className="px-4">
          <TabsList className="w-full">
            <TabsTrigger value="trends" className="flex-1 min-h-11">
              <Text>{t("trends")}</Text>
            </TabsTrigger>
            <TabsTrigger value="budgets" className="flex-1 min-h-11">
              <Text>{t("budgets")}</Text>
            </TabsTrigger>
          </TabsList>
        </View>

        <TabsContent value="trends" className="flex-1">
          <View className="flex-row px-4 my-4">
            <MonthNavigator
              value={new Date(selectedYear, selectedMonth, 1)}
              onChange={(d) => setSelectedDate(d.getMonth(), d.getFullYear())}
            />
          </View>

          {categoryError ? (
            <View className="flex-row items-center justify-between px-4 py-2 mx-4 mb-4 rounded-xl bg-destructive/10">
              <Text className="text-sm text-destructive">{t("error_load_categories")}</Text>
              <Button variant="outline" size="sm" onPress={fetchCategories}>
                {t("onboarding_retry")}
              </Button>
            </View>
          ) : null}

          <TrendChart
            month={new Date(selectedYear, selectedMonth, 1)}
            isBalanceHidden={isBalanceHidden}
          />

          {filteredCategories.length > 1 ? (
            <View className="relative items-center justify-center w-full mb-6 mt-4">
              <PieChart
                data={data}
                innerRadius={0.8}
                selectedIndex={selectedIndex}
                onSegmentPress={(index) =>
                  setSelectedCategoryId(
                    filteredCategories[index].id === selectedCategoryId
                      ? null
                      : filteredCategories[index].id,
                  )
                }
              />

              <View className="absolute items-center justify-center px-10" pointerEvents="none">
                <Text
                  className="text-xl font-bold text-center"
                  style={{ fontVariant: ["tabular-nums"] }}
                  numberOfLines={1}
                >
                  {isBalanceHidden
                    ? "********"
                    : formatCurrency(selectedCategory?.totalAmount || monthlyExpense)}
                </Text>
                <Text className="text-sm text-center text-muted-foreground" numberOfLines={1}>
                  {selectedCategory ? selectedCategory.name : t("spent")}
                </Text>
              </View>
            </View>
          ) : null}

          {monthlyIncome > 0 || monthlyExpense > 0 ? (
            <View className="flex-row items-start justify-center gap-8 px-4 mb-6">
              <View className="items-center">
                <Text
                  className={`text-base font-bold ${isBalanceHidden ? "text-foreground" : "text-income"}`}
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {isBalanceHidden ? "********" : formatCurrency(monthlyIncome)}
                </Text>
                <Text variant="small" className="text-muted-foreground">
                  {t("income")}
                </Text>
                {changeSubtext(incomeChange)}
              </View>
              <View className="items-center">
                <Text
                  className={`text-base font-bold ${isBalanceHidden ? "text-foreground" : "text-expense"}`}
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {isBalanceHidden ? "********" : formatCurrency(monthlyExpense)}
                </Text>
                <Text variant="small" className="text-muted-foreground">
                  {t("expense")}
                </Text>
                {changeSubtext(expenseChange)}
              </View>
              <View className="items-center">
                <Text className="text-base font-bold" style={{ fontVariant: ["tabular-nums"] }}>
                  {isBalanceHidden ? "********" : formatSignedAmount(netCashflow)}
                </Text>
                <Text variant="small" className="text-muted-foreground">
                  {t("net_cashflow")}
                </Text>
                {changeSubtext(netChange)}
              </View>
            </View>
          ) : null}
          {hasPreviousComparison && !isBalanceHidden ? (
            <Text variant="small" className="text-center text-muted-foreground mb-6 -mt-3">
              {t("vs_last_month")}
            </Text>
          ) : null}

          {filteredCategories.length === 0 && !categoryError && (
            <EmptyState
              icon="pie-chart-outline"
              title={t("no_categories_found")}
              actionLabel={t("add_transaction")}
              onAction={() => router.push("/add-transaction")}
            />
          )}
          <FlatList
            className="w-full"
            data={filteredCategories}
            ListFooterComponent={
              <WeekdayChart
                month={new Date(selectedYear, selectedMonth, 1)}
                isBalanceHidden={isBalanceHidden}
              />
            }
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handleCategoryPress(item.id)}
                accessibilityRole="button"
                accessibilityLabel={item.name}
                accessibilityState={{ selected: item.id === selectedCategoryId }}
                className={
                  item.id === selectedCategoryId
                    ? "bg-primary/10 active:opacity-80"
                    : "active:opacity-80"
                }
              >
                <CategoryCard
                  isHidden={isBalanceHidden}
                  sharePercent={
                    monthlyExpense > 0 ? ((item.totalAmount || 0) / monthlyExpense) * 100 : 0
                  }
                  category={{
                    id: item.id,
                    name: item.name,
                    totalTransaction: item.totalTransactions || 0,
                    type: "expense",
                    amount: item.totalAmount || 0,
                    icon: item.icon as IoniconsIconName,
                    color: item.color,
                  }}
                />
              </Pressable>
            )}
          />
        </TabsContent>
        <TabsContent value="budgets" className="flex-1">
          <BudgetsView selectedMonth={selectedMonth} selectedYear={selectedYear} />
        </TabsContent>
      </Tabs>
    </View>
  );
}
