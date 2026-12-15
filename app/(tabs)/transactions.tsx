import { BottomSheetModal } from "@gorhom/bottom-sheet";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, SectionList, View } from "react-native";
import {
  TransactionCard,
  resolveTransactionDisplay,
} from "@/components/dashboard/transaction-card";
import { TransactionFilterSheet } from "@/components/transactions/transaction-filter-sheet";
import { Button } from "@/components/ui/button";
import { MonthPicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useThemeColor } from "@/lib/colors";
import { groupTransactionsByDate } from "@/lib/date-utils";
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
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);

  const foregroundColor = useThemeColor("--foreground");
  const primaryColor = useThemeColor("--primary");

  const filterSheetRef = useRef<BottomSheetModal>(null);

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
      fetchWallets();
    }, [fetchTransactions, fetchWallets]),
  );

  const language = useSettingsStore((s) => s.language);
  const [searchQuery, setSearchQuery] = useState("");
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

  const hasActiveFilters = Object.values(filters).some((val) => !!val);

  const handlePrevMonth = () => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(newDate.getMonth() - 1);
    setMonth(newDate);
  };

  const handleNextMonth = () => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(newDate.getMonth() + 1);
    setMonth(newDate);
  };

  const monthLocale = language === "id" ? "id-ID" : "en-US";

  return (
    <View className="flex-1 bg-background">
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border bg-card">
        <View className="flex-row items-center space-x-4">
          <Pressable
            onPress={handlePrevMonth}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            className="p-2.5 active:opacity-50"
          >
            <Ionicons name="chevron-back" size={24} color={foregroundColor} />
          </Pressable>
          <View className="flex-1 px-2">
            <MonthPicker
              value={currentMonth}
              onChange={setMonth}
              formatDate={(date) =>
                date.toLocaleDateString(monthLocale, { month: "long", year: "numeric" })
              }
              className="justify-center min-h-0 py-2 bg-transparent border-0"
            />
          </View>
          <Pressable
            onPress={handleNextMonth}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            className="p-2.5 active:opacity-50"
          >
            <Ionicons name="chevron-forward" size={24} color={foregroundColor} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => filterSheetRef.current?.present()}
          accessibilityRole="button"
          accessibilityLabel={
            hasActiveFilters ? "Filter transactions, filters active" : "Filter transactions"
          }
          className="relative p-2.5 active:opacity-50"
        >
          <Ionicons
            name={hasActiveFilters ? "filter" : "filter-outline"}
            size={24}
            color={hasActiveFilters ? primaryColor : foregroundColor}
          />
          {hasActiveFilters && (
            <View className="absolute top-1 right-1 size-2.5 rounded-full bg-destructive border border-background" />
          )}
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

      {loadError && groupedTransactions.length > 0 ? (
        <View className="flex-row items-center justify-between px-4 py-2 mx-4 mt-3 rounded-xl bg-destructive/10">
          <Text className="text-sm text-destructive">{t("error_load_transactions")}</Text>
          <Button variant="outline" size="sm" onPress={fetchTransactions}>
            {t("onboarding_retry")}
          </Button>
        </View>
      ) : null}

      <SectionList
        className="px-4 py-2"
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
        renderSectionHeader={({ section: { title } }) => (
          <Text className="mt-6 mb-3 ml-1 text-sm font-medium text-muted-foreground">{title}</Text>
        )}
        onEndReached={loadMoreTransactions}
        onEndReachedThreshold={0.5}
        ListFooterComponent={hasMore ? <ActivityIndicator className="my-4" color="#888" /> : null}
        ListEmptyComponent={
          loadError ? (
            <View className="mt-10 items-center gap-3 px-4">
              <Text className="text-center text-destructive">{t("error_load_transactions")}</Text>
              <Button variant="outline" onPress={fetchTransactions}>
                {t("onboarding_retry")}
              </Button>
            </View>
          ) : hasActiveFilters || searchQuery.trim() ? (
            <View className="mt-10 items-center gap-3 px-4">
              <Text className="text-center text-muted-foreground">{t("no_results_filter")}</Text>
              <Button
                variant="outline"
                onPress={() => {
                  setFilters({});
                  setSearchQuery("");
                }}
              >
                {t("reset_filters")}
              </Button>
            </View>
          ) : (
            <View className="mt-10 items-center gap-3 px-4">
              <Text className="text-center text-muted-foreground">{t("no_transactions_yet")}</Text>
              <Button variant="outline" onPress={() => router.push("/add-transaction")}>
                {t("add_transaction")}
              </Button>
            </View>
          )
        }
      />

      <TransactionFilterSheet ref={filterSheetRef} />
    </View>
  );
}
