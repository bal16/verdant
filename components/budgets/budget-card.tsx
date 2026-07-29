import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Progress } from "../ui/progress";
import { Text } from "../ui/text";
import { useCurrencyFormatter } from "@/lib/currency-utils";

export interface BudgetCardProps {
  budget: {
    name: string;
    category: string;
    spent: number;
    total: number;
    icon: IoniconsIconName;
  };
  onPress?: () => void;
}

export const BudgetCard = ({ budget, onPress }: BudgetCardProps) => {
  const formatCurrency = useCurrencyFormatter();
  const spentPercentage = calculatePercentage(budget.spent, budget.total);
  const spentPercentageCategory = categorizeSpentPercentage(spentPercentage);
  const remaining = budget.total - budget.spent;
  const isOverbudget = remaining < 0;

  return (
    <View className="p-4 mb-4 border rounded-xl bg-card border-border">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 gap-3">
          <View className="p-3 rounded-xl bg-primary/10">
            <Ionicons name={budget.icon} size={24} className="text-primary" />
          </View>

          <View className="flex-1 pr-2">
            <Text
              variant="p"
              className="font-medium text-foreground"
              numberOfLines={1}
            >
              {budget.name}
            </Text>
            <Text variant="small" className="font-semibold text-muted-foreground mt-0.5">
              {formatCurrency(budget.spent)} / {formatCurrency(budget.total)}
            </Text>
          </View>
        </View>
        <View className="items-end justify-center">
          <Text variant="p" className="text-lg font-bold">
            {spentPercentage.toFixed(0)}%
          </Text>
          <Text variant="small" className="text-muted-foreground">
            Spent
          </Text>
        </View>
      </View>
      
      <View className="mt-4">
        <Progress
          value={Math.min(spentPercentage, 100)}
          indicatorClassName={
            spentPercentageCategory === "Low"
              ? "bg-green-500"
              : spentPercentageCategory === "Medium"
                ? "bg-yellow-500"
                : "bg-red-500"
          }
        />
        <View className="flex-row justify-end mt-2">
          {isOverbudget ? (
            <Text className="text-xs font-medium text-red-500">
              Overbudget: {formatCurrency(Math.abs(remaining))}
            </Text>
          ) : (
            <Text className="text-xs font-medium text-muted-foreground">
              Remaining: {formatCurrency(remaining)}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
};

const calculatePercentage = (spent: number, total: number) => {
  if (total === 0) return 0;
  return (spent / total) * 100;
};

const categorizeSpentPercentage = (percentage: number) => {
  if (percentage <= 50) return "Low";
  if (percentage < 80) return "Medium";
  return "High";
};
