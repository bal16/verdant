import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { View } from "react-native";
import { Progress } from "../ui/progress";
import { Text } from "../ui/text";

export interface BudgetCardProps {
  budget: {
    name: string;
    category: string;
    spent: number;
    total: number;
    icon: IoniconsIconName;
  };
}

export const BudgetCard = ({ budget }: BudgetCardProps) => {
  const spentPercentage = calculatePercentage(budget.spent, budget.total);
  const spentPercentageCategory = categorizeSpentPercentage(spentPercentage);
  return (
    <View className="p-4 mb-6 border rounded-lg bg-card border-border">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center justify-between gap-10 ">
          <View className="p-3 rounded-lg bg-muted-foreground/10">
            <Text className="text-muted-foreground">
              <Ionicons name={budget.icon} size={24} color="currentColor" />
            </Text>
          </View>

          <View>
            <Text
              variant="p"
              className="tracking-widest uppercase text-muted-foreground"
            >
              {budget.name}
            </Text>
            <Text variant="h4" className="font-semibold">
              Rp{budget.spent.toLocaleString()}/{budget.total.toLocaleString()}
            </Text>
          </View>
        </View>
        <View className="">
          <Text variant="p" className="text-xl font-semibold">
            {spentPercentage.toFixed(0)}%
          </Text>
          <Text variant="small" className="text-muted-foreground">
            Spent
          </Text>
        </View>
      </View>
      <View className="mt-4">
        <Progress
          value={spentPercentage}
          indicatorClassName={
            spentPercentageCategory === "Low"
              ? "bg-green-500"
              : spentPercentageCategory === "Medium"
                ? "bg-yellow-500"
                : "bg-red-500"
          }
        />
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
