import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { Text } from "@/components/ui/text";

export interface BudgetCardProps {
  budget: {
    name: string;
    category: string;
    spent: number;
    total: number;
    icon: IoniconsIconName;
    periodLabel?: string;
  };
  onPress?: () => void;
}

const METER_SEGMENTS = 10;

export const BudgetCard = ({ budget }: BudgetCardProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");
  const warningColor = useThemeColor("--warning");
  const expenseColor = useThemeColor("--expense");

  const spentPercentage = budget.total === 0 ? 0 : (budget.spent / budget.total) * 100;
  const remaining = budget.total - budget.spent;
  const isOverbudget = remaining < 0;
  const filledSegments =
    spentPercentage >= 100 ? METER_SEGMENTS : Math.ceil((spentPercentage / 100) * METER_SEGMENTS);

  const segmentColor = (index: number) => {
    if (isOverbudget) return expenseColor;
    return index < 7 ? primaryColor : warningColor;
  };

  return (
    <View className="px-4 py-4 border-b border-border">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 min-w-0 gap-3 mr-3">
          <Ionicons name={budget.icon} size={24} color={foregroundColor} />
          <View className="flex-1 min-w-0">
            <Text variant="p" className="font-semibold text-foreground" numberOfLines={1}>
              {budget.name}
            </Text>
            <Text
              variant="small"
              className="font-semibold text-muted-foreground mt-0.5"
              style={{ fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              {formatCurrency(budget.spent)} / {formatCurrency(budget.total)}
            </Text>
            {budget.periodLabel ? (
              <Text variant="small" className="mt-0.5 text-muted-foreground" numberOfLines={1}>
                {budget.periodLabel}
              </Text>
            ) : null}
          </View>
        </View>
        <View className="items-end justify-center">
          <Text variant="p" className="text-lg font-bold" style={{ fontVariant: ["tabular-nums"] }}>
            {spentPercentage.toFixed(0)}%
          </Text>
          <Text variant="small" className="text-muted-foreground">
            {t("spent")}
          </Text>
        </View>
      </View>

      <View className="mt-3">
        <View className="flex-row gap-1">
          {Array.from({ length: METER_SEGMENTS }, (_, index) => (
            <View
              key={index}
              className="flex-1 h-2 rounded-full bg-secondary"
              style={index < filledSegments ? { backgroundColor: segmentColor(index) } : undefined}
            />
          ))}
        </View>
        <View className="flex-row justify-end mt-2">
          {isOverbudget ? (
            <Text
              className="text-xs font-medium text-expense"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {t("budget_overbudget", { amount: formatCurrency(Math.abs(remaining)) })}
            </Text>
          ) : (
            <Text
              className="text-xs font-medium text-muted-foreground"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {t("budget_remaining", { amount: formatCurrency(remaining) })}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
};
