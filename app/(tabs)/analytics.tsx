import { CategoryCard } from "@/components/analytics/category-card";
import { PieChart } from "@/components/ui/pie-chart";
import { Text } from "@/components/ui/text";
import { useCategoryStore } from "@/store/useCategoryStore";
import { formatCurrency } from "@/lib/currency-utils";
import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { Button } from "@/components/ui/button";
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
    <View className="items-center flex-1 p-4 bg-background text-foreground">
      <Text variant="h3" className="font-bold">
        Monthly Breakdown
      </Text>

      <View className="flex-row items-center justify-between w-full px-4 my-4">
        <Button 
          variant="ghost" 
          size="icon" 
          onPress={handlePrevMonth} 
          icon={<Ionicons name="chevron-back" size={24} color={iconColor} />} 
        />
        <Text className="text-lg font-semibold">{monthName} {selectedYear}</Text>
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
        className="w-full"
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
    </View>
  );
}
