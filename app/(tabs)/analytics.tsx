import { CategoryCard } from "@/components/analytics/category-card";
import { PieChart } from "@/components/ui/pie-chart";
import { Text } from "@/components/ui/text";
import { useCategoryStore } from "@/store/useCategoryStore";
import { formatCurrency } from "@/lib/currency-utils";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useEffect } from "react";
import { View } from "react-native";
import { FlatList } from "react-native-gesture-handler";

export default function Analytics() {
  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const data = categories?.map((category) => {
    const amount = (category.transactions ?? []).reduce(
      (acc, transaction) => acc + transaction.amount,
      0,
    );
    return {
      name: category.name,
      value: amount,
      color: category.color,
    };
  });
  const monthlyExpense = categories?.reduce((acc, category) => {
    const amount = (category.transactions ?? []).reduce(
      (acc, transaction) => acc + transaction.amount,
      0,
    );
    return acc + amount;
  }, 0);
  return (
    <View className="items-center flex-1 p-4 bg-background text-foreground">
      <Text variant="h3" className="font-bold">
        Monthly Breakdown
      </Text>
      <Text className="text-muted-foreground mb-4">July 2026</Text>

      <View className="relative w-full items-center justify-center mb-6">
        <PieChart data={data} innerRadius={0.6} />
        
        <View className="absolute items-center justify-center" pointerEvents="none">
          <Text className="text-xl font-bold text-center">
            {formatCurrency(monthlyExpense)}
          </Text>
          <Text className="text-sm text-center text-muted-foreground">Spent</Text>
        </View>
      </View>

      {categories?.length === 0 && (
        <Text className="text-center text-muted-foreground">
          No categories found
        </Text>
      )}
      <FlatList
        className="w-full"
        data={categories}
        renderItem={({ item }) => {
          const amount = (item.transactions ?? []).reduce(
            (acc, transaction) => acc + transaction.amount,
            0,
          );
          const transactionsCount = (item.transactions ?? []).length;
          return transactionsCount > 0 ? (
            <CategoryCard
              key={item.id}
              category={{
                id: item.id,
                name: item.name,
                totalTransaction: transactionsCount,
                type: "expense",
                amount,
                icon: item.icon as IoniconsIconName,
                color: item.color,
              }}
            />
          ) : null;
        }}
      />
    </View>
  );
}
