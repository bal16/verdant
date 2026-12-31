import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, SectionList, View } from "react-native";
import {
  TransactionCard,
  resolveTransactionDisplay,
} from "@/components/dashboard/transaction-card";
import { EmptyState } from "@/components/shared/empty-state";
import { MonthNavigator } from "@/components/shared/month-navigator";
import type { DateRangeValue } from "@/components/shared/date-field";
import { DateFieldSheet } from "@/components/shared/date-field-sheet";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { SpendCalendar } from "@/components/transactions/spend-calendar";
import { TransactionFilterSheet } from "@/components/transactions/transaction-filter-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import { useCurrencyFormatter } from "@/lib/currency-utils";
import { groupTransactionsByDate } from "@/lib/date-utils";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";
import { useSettingsStore } from "@/store/useSettingsStore";

export default function Transactions() {
  const { t } = useTranslation();
  const router = useRouter();
  const transactions = useTransactionStore((state) => state.transactions);
  const loadMoreTransactions = useTransactionStore((state) => state.loadMoreTransactions);
  const fetchTransactions = useTransactionStore((state) => state.fetchTransactions);
  const hasMore = useTransactionStore((state) => state.hasMore);
  const setEditingTransaction = useTransactionStore((state) => state.setEditingTransaction);

  const currentMonth = useTransactionStore((state) => state.currentMonth);
  const setMonth = useTransactionStore((state) => state.setMonth);
  const filters = useTransactionStore((state) => state.filters);
  const setFilters = useTransactionStore((state) => state.setFilters);
  const loadError = useTransactionStore((state) => state.error);
  const cursor = useTransactionStore((state) => state.cursor);
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  const primaryColor = useThemeColor("--primary");
  const mutedColor = useThemeColor("--muted-foreground");
  const formatCurrency = useCurrencyFormatter();
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");

  const filterSheetRef = useRef<BottomSheetModal>(null);
  const rangeSheetRef = useRef<BottomSheetModal>(null);
  const pendingRangeCallbackRef = useRef<((range: DateRangeValue | null) => void) | null>(null);
  const [rangeInitial, setRangeInitial] = useState<DateRangeValue>({ start: null, end: null });
  const [rangeResetKey, setRangeResetKey] = useState(0);
  const [isRangePickerOpen, setIsRangePickerOpen] = useState(false);
  // Registered after the filter sheet's own handler (inside
  // TransactionFilterSheet) so hardware back pops the range sheet first.
  useBottomSheetBackHandler(rangeSheetRef);

  const openRangePicker = (
    current: DateRangeValue,
    onPick: (range: DateRangeValue | null) => void,
  ) => {
    setRangeInitial(current);
    pendingRangeCallbackRef.current = onPick;
    setRangeResetKey((key) => key + 1);
    setIsRangePickerOpen(true);
    rangeSheetRef.current?.present();
  };

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
      fetchWallets();
      // The filter sheet reads categories from this store; without fetching
      // here its Category group only ever shows "All Categories".
      fetchCategories();
    }, [fetchTransactions, fetchWallets, fetchCategories]),
  );

  const language = useSettingsStore((s) => s.language);
  const [searchQuery, setSearchQuery] = useState("");
  const reviewParams = useLocalSearchParams<{ reviewQuery?: string; reviewDate?: string }>();
  const appliedReviewRef = useRef<string | null>(null);

  // Navigate here from the quick-insert duplicate warning: scope the list to the
  // matched transaction's month and prefill the search query for its merchant.
  useEffect(() => {
    const query =
      typeof reviewParams.reviewQuery === "string" ? reviewParams.reviewQuery.trim() : "";
    const rawDate =
      typeof reviewParams.reviewDate === "string" ? Number(reviewParams.reviewDate) : NaN;
    if (!query && !Number.isFinite(rawDate)) return;
    const key = `${query}:${String(rawDate)}`;
    if (appliedReviewRef.current === key) return;
    appliedReviewRef.current = key;
    if (query) setSearchQuery(query);
    setFilters({});
    if (Number.isFinite(rawDate)) {
      const matchedDate = new Date(rawDate);
      if (!Number.isNaN(matchedDate.getTime())) {
        setMonth(new Date(matchedDate.getFullYear(), matchedDate.getMonth(), 1));
      }
    }
  }, [reviewParams.reviewQuery, reviewParams.reviewDate, setFilters, setMonth]);
  const walletNamesById = useMemo(
    () => new Map(wallets.map((wallet) => [wallet.id, wallet.name])),
    [wallets],
  );
  const searchedTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return transactions;
    return transactions.filter((item) => {
      const haystack = [
        item.notes,
        item.category?.name,
        item.walletId ? walletNamesById.get(item.walletId) : undefined,
        item.targetWalletId ? walletNamesById.get(item.targetWalletId) : undefined,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [transactions, searchQuery, walletNamesById]);
  const groupedTransactions = useMemo(
    () =>
      groupTransactionsByDate(searchedTransactions, language, {
        today: t("today"),
        yesterday: t("yesterday"),
      }),
    [searchedTransactions, language, t],
  );

  // Searching must cover the whole active period, not only the first loaded
  // batch: keep paging (within the store's month/range scope) until the
  // cursor runs out. The cursor changes on every page, so it retriggers this.
  useEffect(() => {
    if (!searchQuery.trim() || !cursor || loadError) return;
    loadMoreTransactions();
  }, [searchQuery, cursor, loadError, loadMoreTransactions]);

  const activeFilterCount =
    [filters.type, filters.walletId, filters.categoryId].filter(Boolean).length +
    (filters.dateFrom || filters.dateTo ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0;
  const isSearchOrFilterActive = hasActiveFilters || !!searchQuery.trim();

  const searchedIncomeTotal = searchedTransactions
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + item.amount, 0);
  const searchedExpenseTotal = searchedTransactions
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + item.amount, 0);

  const activeCalendarDate =
    filters.dateFrom &&
    filters.dateTo &&
    filters.dateFrom.toDateString() === filters.dateTo.toDateString()
      ? filters.dateFrom
      : null;

  const handleMonthChange = (date: Date) => {
    if (filters.dateFrom || filters.dateTo) {
      setFilters({ ...filters, dateFrom: undefined, dateTo: undefined });
    }
    setMonth(date);
  };

  const formatSignedAmount = (amount: number) =>
    `${amount < 0 ? "-" : "+"}${formatCurrency(Math.abs(amount))}`;

  const monthLocale = language === "id" ? "id-ID" : "en-US";

  const formatScopeDate = (date: Date) =>
    date.toLocaleDateString(monthLocale, { day: "numeric", month: "short", year: "numeric" });
  const scopeLabel =
    filters.dateFrom || filters.dateTo
      ? filters.dateFrom && filters.dateTo
        ? `${formatScopeDate(filters.dateFrom)} – ${formatScopeDate(filters.dateTo)}`
        : formatScopeDate((filters.dateFrom ?? filters.dateTo) as Date)
      : currentMonth.toLocaleDateString(monthLocale, { month: "long", year: "numeric" });

  return (
    <View className="flex-1 bg-background">
      <View className="flex-row items-center gap-2 px-4 py-3 border-b border-border bg-card">
        <MonthNavigator
          value={currentMonth}
          onChange={handleMonthChange}
          formatDate={(date) =>
            date.toLocaleDateString(monthLocale, { month: "short", year: "numeric" })
          }
        />

        <Pressable
          onPress={() => filterSheetRef.current?.present()}
          accessibilityRole="button"
          accessibilityLabel={
            hasActiveFilters ? "Filter transactions, filters active" : "Filter transactions"
          }
          className="flex-row items-center gap-1.5 shrink-0 min-h-11 px-3 rounded-full border border-border bg-background active:opacity-60"
        >
          <Ionicons
            name={hasActiveFilters ? "filter" : "filter-outline"}
            size={18}
            color={primaryColor}
          />
          <Text
            variant="small"
            className={hasActiveFilters ? "font-semibold text-primary" : "font-medium"}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {hasActiveFilters
              ? `${t("filter_transactions")} ${activeFilterCount}`
              : t("filter_transactions")}
          </Text>
        </Pressable>
      </View>

      <View className="px-4 pt-3">
        <Input
          value={searchQuery}
          onChangeText={setSearchQuery}
          accessibilityLabel="Search transactions"
          placeholder={t("search_transactions")}
          returnKeyType="search"
          leadingIcon={
            <Text className="mr-2 text-muted-foreground">
              <Ionicons name="search-outline" size={18} color="currentColor" />
            </Text>
          }
        />
      </View>

      <View className="px-4 pt-3">
        <SegmentedControl
          value={viewMode}
          onChange={(value) => setViewMode(value)}
          options={[
            { label: t("list_view"), value: "list" as const, icon: "list-outline" },
            { label: t("calendar_view"), value: "calendar" as const, icon: "calendar-outline" },
          ]}
        />
      </View>

      {isSearchOrFilterActive ? (
        <View className="flex-row items-center justify-between px-4 pt-3">
          <View className="gap-0.5">
            <Text
              variant="small"
              className="text-muted-foreground"
              style={{ fontVariant: ["tabular-nums"] }}
            >
              {t("search_results_count", { count: searchedTransactions.length })}
            </Text>
            <Text variant="small" className="text-muted-foreground" numberOfLines={1}>
              {scopeLabel}
            </Text>
          </View>
          <View className="flex-row gap-3">
            <Text
              variant="small"
              className={`font-semibold ${isBalanceHidden ? "text-foreground" : "text-income"}`}
              style={{ fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              {t("income")} {isBalanceHidden ? "********" : formatCurrency(searchedIncomeTotal)}
            </Text>
            <Text
              variant="small"
              className={`font-semibold ${isBalanceHidden ? "text-foreground" : "text-expense"}`}
              style={{ fontVariant: ["tabular-nums"] }}
              numberOfLines={1}
            >
              {t("expense")} {isBalanceHidden ? "********" : formatCurrency(searchedExpenseTotal)}
            </Text>
          </View>
        </View>
      ) : null}

      {viewMode === "calendar" ? (
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 24 }}>
          <SpendCalendar
            month={currentMonth}
            onMonthChange={setMonth}
            walletId={filters.walletId}
            categoryId={filters.categoryId}
            type={filters.type}
            searchQuery={searchQuery}
            activeDate={activeCalendarDate}
            isBalanceHidden={isBalanceHidden}
            onDayPress={(date) => {
              if (!date) {
                setFilters({ ...filters, dateFrom: undefined, dateTo: undefined });
              } else {
                setFilters({
                  ...filters,
                  dateFrom: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
                  dateTo: new Date(
                    date.getFullYear(),
                    date.getMonth(),
                    date.getDate(),
                    23,
                    59,
                    59,
                    999,
                  ),
                });
              }
            }}
          />
        </ScrollView>
      ) : (
        <>
          {loadError && groupedTransactions.length > 0 ? (
            <View className="flex-row items-center justify-between px-4 py-2 mx-4 mt-3 rounded-xl bg-destructive/10">
              <Text className="text-sm text-destructive">{t("error_load_transactions")}</Text>
              <Button variant="outline" size="sm" onPress={fetchTransactions}>
                {t("onboarding_retry")}
              </Button>
            </View>
          ) : null}

          <SectionList
            className="py-2"
            sections={groupedTransactions}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TransactionCard
                onPress={() => setEditingTransaction(item)}
                isHidden={isBalanceHidden}
                transaction={{
                  ...item,
                  ...resolveTransactionDisplay(item, wallets, t),
                }}
              />
            )}
            renderSectionHeader={({ section }) => {
              const dayNet = section.data.reduce((sum, item) => {
                if (item.type === "income") return sum + item.amount;
                if (item.type === "expense") return sum - item.amount;
                return sum;
              }, 0);
              return (
                <View className="flex-row items-center justify-between mt-6 mb-3 px-4">
                  <Text className="text-sm font-medium text-muted-foreground">{section.title}</Text>
                  <Text
                    variant="small"
                    className={`font-semibold ${
                      isBalanceHidden
                        ? "text-foreground"
                        : dayNet > 0
                          ? "text-income"
                          : dayNet < 0
                            ? "text-expense"
                            : "text-muted-foreground"
                    }`}
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {isBalanceHidden ? "********" : formatSignedAmount(dayNet)}
                  </Text>
                </View>
              );
            }}
            onEndReached={loadMoreTransactions}
            onEndReachedThreshold={0.5}
            ListFooterComponent={
              hasMore ? <ActivityIndicator className="my-4" color={mutedColor} /> : null
            }
            ListEmptyComponent={
              loadError ? (
                <View className="mt-10 items-center gap-3 px-4">
                  <Text className="text-center text-destructive">
                    {t("error_load_transactions")}
                  </Text>
                  <Button variant="outline" onPress={fetchTransactions}>
                    {t("onboarding_retry")}
                  </Button>
                </View>
              ) : hasActiveFilters || searchQuery.trim() ? (
                <EmptyState
                  icon="search-outline"
                  title={t("no_results_filter")}
                  actionLabel={t("reset_filters")}
                  onAction={() => {
                    setFilters({});
                    setSearchQuery("");
                  }}
                />
              ) : (
                <EmptyState
                  icon="receipt-outline"
                  title={t("no_transactions_yet")}
                  actionLabel={t("add_transaction")}
                  onAction={() => router.push("/add-transaction")}
                />
              )
            }
          />
        </>
      )}

      <TransactionFilterSheet
        ref={filterSheetRef}
        onRequestRangePicker={openRangePicker}
        isRangePickerOpen={isRangePickerOpen}
      />

      <DateFieldSheet
        ref={rangeSheetRef}
        mode="range"
        resetKey={rangeResetKey}
        locale={monthLocale}
        initialRangeStart={rangeInitial.start}
        initialRangeEnd={rangeInitial.end}
        onApplyRange={(range) => pendingRangeCallbackRef.current?.(range)}
        onResetRange={() => pendingRangeCallbackRef.current?.(null)}
        onDismiss={() => setIsRangePickerOpen(false)}
      />
    </View>
  );
}
