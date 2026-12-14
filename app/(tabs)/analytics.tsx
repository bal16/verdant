import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { FlatList } from "react-native-gesture-handler";
import { BudgetsView } from "@/components/analytics/budgets-view";
import { CategoryCard } from "@/components/analytics/category-card";
import { Button } from "@/components/ui/button";
import { MonthPicker } from "@/components/ui/date-picker";
import { PieChart } from "@/components/ui/pie-chart";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useWalletStore } from "@/store/useWalletStore";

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
  const iconColor = useThemeColor("--foreground");

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [fetchCategories]),
  );

  const handlePrevMonth = () => {
    if (selectedMonth === 0) setSelectedDate(11, selectedYear - 1);
    else setSelectedDate(selectedMonth - 1, selectedYear);
  };
  const handleNextMonth = () => {
    if (selectedMonth === 11) setSelectedDate(0, selectedYear + 1);
    else setSelectedDate(selectedMonth + 1, selectedYear);
  };

  // const monthName = new Date(selectedYear, selectedMonth).toLocaleString('default', { month: 'long' });

  const filteredCategories =
    categories?.filter((c) => c.type === "expense" && (c.totalAmount || 0) > 0) || [];

  const data = filteredCategories.map((category) => ({
    name: category.name,
    value: category.totalAmount || 0,
    color: category.color,
  }));

  const monthlyExpense = filteredCategories.reduce((acc, c) => acc + (c.totalAmount || 0), 0);

  return (
    <View className="items-center flex-1 pt-4 bg-background text-foreground">
      <Text variant="h3" className="mb-4 font-bold">
        {t("tab_analytics")}
      </Text>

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
          <View className="flex-row items-center justify-between w-full px-4 my-4">
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              accessibilityLabel="Previous month"
              onPress={handlePrevMonth}
              icon={<Ionicons name="chevron-back" size={24} color={iconColor} />}
            />
            <View className="flex-1 px-2">
              <MonthPicker
                value={new Date(selectedYear, selectedMonth, 1)}
                onChange={(d) => setSelectedDate(d.getMonth(), d.getFullYear())}
                className="justify-center min-h-0 py-2 bg-transparent border-0"
              />
            </View>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              accessibilityLabel="Next month"
              onPress={handleNextMonth}
              icon={<Ionicons name="chevron-forward" size={24} color={iconColor} />}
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

          {filteredCategories.length > 0 ? (
            <View className="relative items-center justify-center w-full mb-6 mt-4">
              <PieChart data={data} innerRadius={0.8} />

              <View className="absolute items-center justify-center" pointerEvents="none">
                <Text
                  className="text-xl font-bold text-center"
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {isBalanceHidden ? "********" : formatCurrency(monthlyExpense)}
                </Text>
                <Text className="text-sm text-center text-muted-foreground">{t("spent")}</Text>
              </View>
            </View>
          ) : null}

          {filteredCategories.length === 0 && !categoryError && (
            <Text className="text-center text-muted-foreground">{t("no_categories_found")}</Text>
          )}
          <FlatList
            className="w-full px-4"
            data={filteredCategories}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <CategoryCard
                isHidden={isBalanceHidden}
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
            )}
          />
        </TabsContent>
        <TabsContent value="budgets" className="flex-1">
          <BudgetsView />
        </TabsContent>
      </Tabs>
    </View>
  );
}
