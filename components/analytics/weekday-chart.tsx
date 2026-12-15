import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { createLogger } from "@/lib/logger";
import { getTransactionsByMonth } from "@/services/transaction.service";
import { useSettingsStore } from "@/store/useSettingsStore";
import { Text } from "@/components/ui/text";

const logger = createLogger("WeekdayChart");

export interface WeekdayChartProps {
  month: Date;
  isBalanceHidden?: boolean;
}

// Expense totals per weekday, Monday first. 2024-01-01 was a Monday, so
// adding the index yields each weekday label in the active locale.
export const WeekdayChart = ({ month, isBalanceHidden = false }: WeekdayChartProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const language = useSettingsStore((s) => s.language);
  const locale = language === "id" ? "id-ID" : "en-US";
  const [totals, setTotals] = useState<number[]>(Array(7).fill(0));

  useEffect(() => {
    try {
      const rows = getTransactionsByMonth(month);
      const next = Array(7).fill(0);
      for (const row of rows) {
        if (row.type !== "expense") continue;
        const mondayIndex = (new Date(row.transactionDate).getDay() + 6) % 7;
        next[mondayIndex] += row.amount;
      }
      setTotals(next);
    } catch (error) {
      logger.error("Failed to load weekday chart data", { err: error, cause: error });
      setTotals(Array(7).fill(0));
    }
  }, [month]);

  const maxTotal = Math.max(...totals);
  if (maxTotal <= 0) {
    return null;
  }

  const busiestIndex = totals.indexOf(maxTotal);
  const busiestLabel = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(
    new Date(2024, 0, 1 + busiestIndex),
  );

  return (
    <View className="px-4 mt-6 mb-4">
      <Text variant="small" className="font-semibold text-muted-foreground mb-3">
        {t("weekday_spend")}
      </Text>
      <View className="gap-2">
        {totals.map((total, index) => {
          const label = new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
            new Date(2024, 0, 1 + index),
          );
          return (
            <View key={label} className="flex-row items-center gap-2">
              <Text variant="small" className="w-10 text-muted-foreground" numberOfLines={1}>
                {label}
              </Text>
              <View className="flex-1 h-3 rounded-full bg-secondary overflow-hidden">
                <View
                  className="h-full rounded-full bg-expense"
                  style={{ width: `${(total / maxTotal) * 100}%` }}
                />
              </View>
              <Text
                variant="small"
                className="w-24 text-right font-medium"
                style={{ fontVariant: ["tabular-nums"] }}
                numberOfLines={1}
              >
                {isBalanceHidden ? "********" : formatCurrency(total)}
              </Text>
            </View>
          );
        })}
      </View>
      <Text variant="small" className="text-muted-foreground mt-3">
        {t("weekday_highest_spend", { day: busiestLabel })}
      </Text>
    </View>
  );
};
