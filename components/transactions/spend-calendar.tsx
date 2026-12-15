import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { CalendarGrid, type DayTotal, formatDateKey } from "@/components/shared/calendar-grid";
import { Text } from "@/components/ui/text";
import { createLogger } from "@/lib/logger";
import {
  convertIdrToDisplay,
  getLocale,
  getSymbol,
  useCurrencyFormatter,
} from "@/lib/currency-utils";
import { getTransactionsByMonth } from "@/services/transaction.service";
import { useSettingsStore } from "@/store/useSettingsStore";

const logger = createLogger("SpendCalendar");

export interface SpendCalendarProps {
  month: Date;
  onMonthChange: (date: Date) => void;
  walletId?: string;
  categoryId?: string;
  type?: "income" | "expense" | "transfer";
  searchQuery?: string;
  activeDate: Date | null;
  onDayPress: (date: Date | null) => void;
  isBalanceHidden?: boolean;
}

interface DayTotals {
  income: number;
  expense: number;
  net: number;
}

export const SpendCalendar = ({
  month,
  onMonthChange,
  walletId,
  categoryId,
  type,
  searchQuery,
  activeDate,
  onDayPress,
  isBalanceHidden = false,
}: SpendCalendarProps) => {
  const { t } = useTranslation();
  const formatCurrency = useCurrencyFormatter();
  const language = useSettingsStore((s) => s.language);
  const displayCurrency = useSettingsStore((s) => s.displayCurrency);
  const exchangeRate = useSettingsStore((s) => s.exchangeRate);
  const locale = language === "id" ? "id-ID" : "en-US";
  const [loadError, setLoadError] = useState(false);

  const [totalsByDay, setTotalsByDay] = useState<Map<string, DayTotals>>(new Map());

  useEffect(() => {
    try {
      const rows = getTransactionsByMonth(month, walletId);
      const query = searchQuery?.trim().toLowerCase() ?? "";
      const totals = new Map<string, DayTotals>();
      for (const row of rows) {
        if (categoryId && row.categoryId !== categoryId) continue;
        if (type && row.type !== type) continue;
        if (query) {
          const haystack = [row.notes, row.category?.name].filter(Boolean).join(" ").toLowerCase();
          if (!haystack.includes(query)) continue;
        }
        const key = formatDateKey(new Date(row.transactionDate));
        const entry = totals.get(key) ?? { income: 0, expense: 0, net: 0 };
        if (row.type === "income") entry.income += row.amount;
        if (row.type === "expense") entry.expense += row.amount;
        entry.net = entry.income - entry.expense;
        totals.set(key, entry);
      }
      setTotalsByDay(totals);
      setLoadError(false);
    } catch (error) {
      logger.error("Failed to load spend calendar totals", { err: error, cause: error });
      setLoadError(true);
    }
  }, [month, walletId, categoryId, type, searchQuery]);

  const dayTotals = useMemo(() => {
    const map = new Map<string, DayTotal>();
    const compact = new Intl.NumberFormat(getLocale(displayCurrency), {
      notation: "compact",
      maximumFractionDigits: 1,
    });
    for (const [key, totals] of totalsByDay) {
      if (totals.net === 0) continue;
      const displayAmount = convertIdrToDisplay(
        Math.abs(totals.net),
        displayCurrency,
        exchangeRate,
      );
      map.set(key, {
        label: `${totals.net < 0 ? "-" : "+"}${getSymbol(displayCurrency)}${compact.format(displayAmount)}`,
        tone: totals.net > 0 ? "income" : "expense",
      });
    }
    return map;
  }, [totalsByDay, displayCurrency, exchangeRate]);

  const detailDate = activeDate ?? new Date();
  const detailKey = formatDateKey(detailDate);
  const detailTotals = totalsByDay.get(detailKey);
  const detailLabel = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
  }).format(detailDate);
  const formatSigned = (amount: number) =>
    `${amount < 0 ? "-" : "+"}${formatCurrency(Math.abs(amount))}`;

  return (
    <View className="px-4 pt-4">
      <CalendarGrid
        locale={locale}
        viewingMonth={month}
        onViewingMonthChange={onMonthChange}
        selected={activeDate}
        dayTotals={isBalanceHidden ? undefined : dayTotals}
        onDayPress={(date) => {
          if (activeDate && formatDateKey(activeDate) === formatDateKey(date)) {
            onDayPress(null);
          } else {
            onDayPress(date);
          }
        }}
      />

      {loadError ? (
        <Text variant="small" className="text-center text-destructive mt-3">
          {t("error_load_transactions")}
        </Text>
      ) : (
        <View className="mt-3 gap-1">
          <Text variant="small" className="text-center font-medium" numberOfLines={1}>
            {detailLabel}
            {detailTotals && !isBalanceHidden
              ? ` · ${t("income")} ${formatCurrency(detailTotals.income)} · ${t("expense")} ${formatCurrency(detailTotals.expense)} · ${formatSigned(detailTotals.net)}`
              : detailTotals
                ? ` · ${t("income")} ******** · ${t("expense")} ******** · ********`
                : ""}
          </Text>
          {activeDate ? (
            <Text variant="small" className="text-center text-muted-foreground">
              {t("calendar_tap_again_clear")}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
};
