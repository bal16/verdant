import Ionicons from "@react-native-vector-icons/ionicons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useThemeColor } from "@/lib/colors";
import { createLogger } from "@/lib/logger";
import { getTransactionsByMonth } from "@/services/transaction.service";
import { AreaChart } from "@/components/ui/area-chart";
import { Text } from "@/components/ui/text";

const logger = createLogger("TrendChart");

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const WEEKS = 8;

export interface TrendChartProps {
  month: Date;
  isBalanceHidden?: boolean;
}

interface WeekBucket {
  start: Date;
  expense: number;
  income: number;
}

// Weekly income and expense for the eight weeks ending at the selected
// month end, compared with the previous eight weeks. Other months are
// loaded through the existing per-month service query and bucketed here.
export const TrendChart = ({ month, isBalanceHidden = false }: TrendChartProps) => {
  const { t } = useTranslation();
  const expenseColor = useThemeColor("--expense");
  const incomeColor = useThemeColor("--income");
  const [buckets, setBuckets] = useState<WeekBucket[]>([]);
  const [previousExpense, setPreviousExpense] = useState(0);

  useEffect(() => {
    try {
      const end = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);
      const currentStart = new Date(end.getTime() - WEEKS * WEEK_MS + 1);
      const previousStart = new Date(currentStart.getTime() - WEEKS * WEEK_MS);
      const rangeStart = new Date(
        previousStart.getFullYear(),
        previousStart.getMonth(),
        previousStart.getDate(),
      );

      const rows: ReturnType<typeof getTransactionsByMonth> = [];
      const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
      const lastMonth = new Date(end.getFullYear(), end.getMonth(), 1);
      while (cursor.getTime() <= lastMonth.getTime()) {
        rows.push(...getTransactionsByMonth(cursor));
        cursor.setMonth(cursor.getMonth() + 1);
      }

      const emptyBuckets = (start: Date): WeekBucket[] =>
        Array.from({ length: WEEKS }, (_, index) => {
          const bucketStart = new Date(start.getTime() + index * WEEK_MS);
          return {
            start: new Date(
              bucketStart.getFullYear(),
              bucketStart.getMonth(),
              bucketStart.getDate(),
            ),
            expense: 0,
            income: 0,
          };
        });

      const current = emptyBuckets(currentStart);
      const previous = emptyBuckets(previousStart);
      for (const row of rows) {
        const time = new Date(row.transactionDate).getTime();
        const bucketIndex = Math.floor((time - currentStart.getTime()) / WEEK_MS);
        const previousIndex = Math.floor((time - previousStart.getTime()) / WEEK_MS);
        const bucket =
          bucketIndex >= 0 && bucketIndex < WEEKS
            ? current[bucketIndex]
            : previousIndex >= 0 && previousIndex < WEEKS
              ? previous[previousIndex]
              : null;
        if (!bucket) continue;
        if (row.type === "expense") bucket.expense += row.amount;
        if (row.type === "income") bucket.income += row.amount;
      }

      setBuckets(current);
      setPreviousExpense(previous.reduce((sum, bucket) => sum + bucket.expense, 0));
    } catch (error) {
      logger.error("Failed to load trend chart data", { err: error, cause: error });
      setBuckets([]);
      setPreviousExpense(0);
    }
  }, [month]);

  const totalExpense = buckets.reduce((sum, bucket) => sum + bucket.expense, 0);
  const totalIncome = buckets.reduce((sum, bucket) => sum + bucket.income, 0);

  if (totalExpense === 0 && totalIncome === 0) {
    return null;
  }

  const expenseChange =
    previousExpense > 0 ? ((totalExpense - previousExpense) / previousExpense) * 100 : null;

  return (
    <View className="px-4 mb-6">
      <View className="flex-row items-center gap-4 mb-2">
        <View className="flex-row items-center gap-1.5">
          <View className="size-2.5 rounded-full bg-expense" />
          <Text variant="small" className="text-muted-foreground">
            {t("expense")}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <View className="size-2.5 rounded-full bg-income" />
          <Text variant="small" className="text-muted-foreground">
            {t("income")}
          </Text>
        </View>
      </View>
      <AreaChart
        data={buckets.map((bucket) => ({
          label: bucket.start.toLocaleDateString(undefined, { day: "numeric", month: "short" }),
          value: bucket.expense,
        }))}
        series={[
          {
            data: buckets.map((bucket) => ({ label: "", value: bucket.expense })),
            color: expenseColor,
          },
          {
            data: buckets.map((bucket) => ({ label: "", value: bucket.income })),
            color: incomeColor,
          },
        ]}
        height={140}
        fillOpacity={0.25}
        showGrid={false}
        curved={false}
      />
      {expenseChange !== null && !isBalanceHidden ? (
        <Text variant="small" className="text-muted-foreground mt-1">
          <Ionicons
            name={expenseChange >= 0 ? "trending-up-outline" : "trending-down-outline"}
            size={14}
            color="currentColor"
          />{" "}
          {expenseChange >= 0 ? "+" : ""}
          {expenseChange.toFixed(0)}% {t("vs_previous_period")}
        </Text>
      ) : null}
    </View>
  );
};
