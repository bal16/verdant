import { TransactionCard } from "@/components/dashboard/transaction-card";
import { UnifiedBalanceCard } from "@/components/dashboard/unified-balance-card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { groupTransactionsByDate } from "@/lib/date-utils";
import {
  getTransactions,
  getTransactionsByMonth,
  type ITransaction,
} from "@/services/transaction.service";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SectionList, View } from "react-native";

export default function Dashboard() {
  const { t } = useTranslation();
  const route = useRouter();
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const totalBalance = useWalletStore((state) => state.totalBalance);
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const toggleBalanceHidden = useWalletStore(
    (state) => state.toggleBalanceHidden,
  );

  const setEditingTransaction = useTransactionStore(
    (state) => state.setEditingTransaction,
  );
  const lastUpdated = useTransactionStore((state) => state.lastUpdated);

  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<ITransaction[]>(
    [],
  );
  const [monthlyTransactions, setMonthlyTransactions] = useState<
    ITransaction[]
  >([]);

  // Fetch data independent of filters
  const loadDashboardData = useCallback(() => {
    // 1. Fetch 5 recent transactions overall
    const { data: recent } = getTransactions(5);
    setRecentTransactions(recent);

    // 2. Fetch all transactions for current month for the chart
    const monthly = getTransactionsByMonth(new Date());
    setMonthlyTransactions(monthly);

    // 3. Refresh wallets to ensure balances are up to date
    fetchWallets();
  }, [fetchWallets]);

  // Trigger load on focus AND when transactions change globally
  useFocusEffect(
    useCallback(() => {
      loadDashboardData();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadDashboardData, lastUpdated]),
  );

  const displayRecent = useMemo(() => {
    let filtered = recentTransactions;
    if (selectedWalletId) {
      filtered = recentTransactions.filter(
        (t) => t.walletId === selectedWalletId,
      );
    }
    return filtered.slice(0, 5); // In case it was more, though we requested 5
  }, [recentTransactions, selectedWalletId]);

  const displayMonthly = useMemo(() => {
    let filtered = monthlyTransactions;
    if (selectedWalletId) {
      filtered = monthlyTransactions.filter(
        (t) => t.walletId === selectedWalletId,
      );
    }
    return filtered;
  }, [monthlyTransactions, selectedWalletId]);

  const groupedRecent = useMemo(
    () => groupTransactionsByDate(displayRecent),
    [displayRecent],
  );

  const displayBalance = selectedWalletId
    ? wallets.find((w) => w.id === selectedWalletId)?.balance || 0
    : totalBalance;

  return (
    <View className="flex flex-1 px-3 bg-background text-foreground">
      <View className="pt-3 mb-2">
        <UnifiedBalanceCard
          balance={displayBalance}
          transactions={displayMonthly}
          wallets={wallets as any[]}
          selectedWalletId={selectedWalletId}
          onSelectWallet={setSelectedWalletId}
          isBalanceHidden={isBalanceHidden}
          toggleBalanceHidden={toggleBalanceHidden}
        />
      </View>
      <View className="flex-row items-center justify-between px-2 mb-4">
        <Text variant="h3" className="font-semibold">
          {t("recent_transactions")}
        </Text>
        <Button
          variant="ghost"
          className="h-auto px-0 py-0"
          onPress={() => route.push("/transactions")}
        >
          {t("view_all")}
        </Button>
      </View>
      <SectionList
        className="px-2 mb-0"
        sections={groupedRecent}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TransactionCard
            onPress={() => setEditingTransaction(item)}
            isHidden={isBalanceHidden}
            transaction={{
              ...item,
              name: item.notes || item.category?.name || "No Name",
              category: item.category?.name || "No Category",
              icon: item.category?.icon as IoniconsIconName,
            }}
          />
        )}
        renderSectionHeader={({ section: { title } }) => (
          <Text className="mt-4 mb-2 ml-1 text-sm font-semibold text-muted-foreground">
            {title}
          </Text>
        )}
        ListEmptyComponent={
          <Text className="mt-4 text-center text-muted-foreground">
            No transactions found
          </Text>
        }
      />
    </View>
  );
}
