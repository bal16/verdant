import { CategoryCard } from "@/components/analytics/category-card";
import { PieChart } from "@/components/ui/pie-chart";
import { MonthPicker } from "@/components/ui/date-picker";
import { Text } from "@/components/ui/text";
import { useCategoryStore } from "@/store/useCategoryStore";
import { formatCurrency } from "@/lib/currency-utils";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BudgetsView } from "@/components/analytics/budgets-view";
import { useThemeColor } from "@/lib/colors";
import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { View } from "react-native";
import { FlatList } from "react-native-gesture-handler";

export default function Analytics() {
  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);
  const selectedMonth = useCategoryStore((state) => state.selectedMonth);
  const selectedYear = useCategoryStore((state) => state.selectedYear);
  const setSelectedDate = useCategoryStore((state) => state.setSelectedDate);
  const iconColor = useThemeColor("--foreground");

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [fetchCategories])
  );

  const handlePrevMonth = () => {
    if (selectedMonth === 0) setSelectedDate(11, selectedYear - 1);
    else setSelectedDate(selectedMonth - 1, selectedYear);
  };
  const handleNextMonth = () => {
    if (selectedMonth === 11) setSelectedDate(0, selectedYear + 1);
    else setSelectedDate(selectedMonth + 1, selectedYear);
  };

  const monthName = new Date(selectedYear, selectedMonth).toLocaleString('default', { month: 'long' });

  const filteredCategories = categories?.filter(c => (c.totalAmount || 0) > 0) || [];

  const data = filteredCategories.map((category) => ({
    name: category.name,
    value: category.totalAmount || 0,
    color: category.color,
  }));
  
  const monthlyExpense = filteredCategories.reduce((acc, c) => acc + (c.totalAmount || 0), 0);
  
  return (
    <View className="items-center flex-1 bg-background text-foreground pt-4">
      <Text variant="h3" className="font-bold mb-4">
        Analytics
      </Text>

      <Tabs defaultValue="trends" className="flex-1 w-full flex-col">
        <View className="px-4">
          <TabsList className="w-full">
            <TabsTrigger value="trends">Trends</TabsTrigger>
            <TabsTrigger value="budgets">Budgets</TabsTrigger>
          </TabsList>
        </View>

        <TabsContent value="trends" className="flex-1">
          <View className="flex-row items-center justify-between w-full px-4 my-4">
            <Button 
              variant="ghost" 
              size="icon" 
              onPress={handlePrevMonth} 
              icon={<Ionicons name="chevron-back" size={24} color={iconColor} />} 
            />
            <View className="flex-1 px-2">
              <MonthPicker 
                value={new Date(selectedYear, selectedMonth, 1)}
                onChange={(d) => setSelectedDate(d.getMonth(), d.getFullYear())}
                className="border-0 bg-transparent min-h-0 py-2 justify-center"
              />
            </View>
            <Button 
              variant="ghost" 
              size="icon" 
              onPress={handleNextMonth} 
              icon={<Ionicons name="chevron-forward" size={24} color={iconColor} />} 
            />
          </View>

          <View className="relative w-full items-center justify-center mb-6">
            <PieChart data={data} innerRadius={0.6} />
            
            <View className="absolute items-center justify-center" pointerEvents="none">
              <Text className="text-xl font-bold text-center">
                {formatCurrency(monthlyExpense)}
              </Text>
              <Text className="text-sm text-center text-muted-foreground">Spent</Text>
            </View>
          </View>

          {filteredCategories.length === 0 && (
            <Text className="text-center text-muted-foreground">
              No categories found
            </Text>
          )}
          <FlatList
            className="w-full px-4"
            data={filteredCategories}
            renderItem={({ item }) => (
              <CategoryCard
                key={item.id}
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
