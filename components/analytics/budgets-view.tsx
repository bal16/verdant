import { BudgetCard } from "@/components/budgets/budget-card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useBudgetStore } from "@/store/useBudgetStore";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useEffect, useRef } from "react";
import { ScrollView, View, Pressable } from "react-native";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { BudgetSheet } from "@/components/budgets/budget-sheet";

export function BudgetsView() {
  const budgets = useBudgetStore((state) => state.budgets);
  const fetchBudgets = useBudgetStore((state) => state.fetchBudgets);
  const setEditingBudget = useBudgetStore((state) => state.setEditingBudget);
  const sheetRef = useRef<BottomSheetModal>(null);

  useEffect(() => {
    fetchBudgets();
  }, [fetchBudgets]);
  const currentMonth = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date());

  return (
    <View className="flex-1 bg-background text-foreground">
      <View className="p-4 mb-4">
        <Text variant="h3" className="mb-3 font-bold">
          Budgets for {currentMonth}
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
            <Pressable 
              key={index} 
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
          textClassName="uppercase tracking-widest"
          onPress={() => {
            setEditingBudget(null);
            sheetRef.current?.present();
          }}
        >
          + Create New Budget
        </Button>
      </ScrollView>

      <BudgetSheet ref={sheetRef} />
    </View>
  );
}
