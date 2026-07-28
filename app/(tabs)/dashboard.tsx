import { UnifiedBalanceCard } from "@/components/dashboard/unified-balance-card";
import { TransactionCard } from "@/components/dashboard/transaction-card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useThemeColor } from "@/lib/colors";
import { useRouter, useFocusEffect } from "expo-router";
import { useMemo, useCallback, useState } from "react";
import { View, SectionList } from "react-native";
import { groupTransactionsByDate } from "@/lib/date-utils";

export default function Dashboard() {
  const route = useRouter();
  const primaryColor = useThemeColor("--primary");
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const totalBalance = useWalletStore((state) => state.totalBalance);
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const toggleBalanceHidden = useWalletStore((state) => state.toggleBalanceHidden);
  const transactions = useTransactionStore((state) => state.transactions);
  const fetchTransactions = useTransactionStore(
    (state) => state.fetchTransactions,
  );
  const setEditingTransaction = useTransactionStore(
    (state) => state.setEditingTransaction,
  );

  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchWallets();
      fetchTransactions();
    }, [fetchWallets, fetchTransactions])
  );

  const recentTransactions = useMemo(() => {
    let filtered = transactions;
    if (selectedWalletId) {
      filtered = transactions.filter((t) => t.walletId === selectedWalletId);
    }
    return filtered.slice(0, 5);
  }, [transactions, selectedWalletId]);
  
  const groupedRecent = useMemo(() => groupTransactionsByDate(recentTransactions), [recentTransactions]);

  const displayBalance = selectedWalletId
    ? wallets.find(w => w.id === selectedWalletId)?.balance || 0
    : totalBalance;

  return (
    <View className="flex flex-1 px-3 bg-background text-foreground">
      <View className="pt-3 mb-2">
        <UnifiedBalanceCard
          balance={displayBalance}
          transactions={transactions}
          wallets={wallets as any[]}
          selectedWalletId={selectedWalletId}
          onSelectWallet={setSelectedWalletId}
          isBalanceHidden={isBalanceHidden}
          toggleBalanceHidden={toggleBalanceHidden}
        />
      </View>
      <View className="flex-row items-center justify-between px-4 pt-2">
        <Text className="text-xl font-semibold">Recent Transactions</Text>
        <Button
          className=" text-muted-foreground"
          onPress={() => route.push("/transactions")}
          variant="link"
        >
          View All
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
          <Text className="text-center mt-4 text-muted-foreground">
            No transactions found
          </Text>
        }
      />
    </View>
  );
}
