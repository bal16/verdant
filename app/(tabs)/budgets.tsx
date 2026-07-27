import { BudgetCard } from "@/components/budgets/budget-card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useBudgetStore } from "@/store/useBudgetStore";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useEffect } from "react";
import { ScrollView, View } from "react-native";

export default function Budgets() {
  const budgets = useBudgetStore((state) => state.budgets);
  const fetchBudgets = useBudgetStore((state) => state.fetchBudgets);

  useEffect(() => {
    fetchBudgets();
  }, [fetchBudgets]);
  return (
    <View className="flex-1 bg-background text-foreground">
      <View className="p-4 mb-4">
        <Text variant="h3" className="mb-3 font-bold">
          Monthly Budget
        </Text>
        <Text variant="p" className="text-muted-foreground text-wrap">
          Monitor your spending across categories.
        </Text>
      </View>

      <ScrollView className="p-4">
        <View className="">
          {budgets.length === 0 && (
            <Text
              variant="p"
              className="text-center text-muted-foreground text-wrap"
            >
              No budgets found. Create a new budget to get started.
            </Text>
          )}
        </View>
        <View className="mb-4 space-y-2">
          {budgets.map((budget, index) => (
            <BudgetCard
              key={index}
              budget={{
                name: budget.categoryName!,
                category: budget.categoryName!,
                spent: budget.totalSpent!,
                total: budget.amount,
                icon: budget.categoryIcon as IoniconsIconName,
              }}
            />
          ))}
        </View>
        <Button variant="outline" textClassName="uppercase tracking-widest">
          + Create New Budget
        </Button>
      </ScrollView>
    </View>
  );
}
