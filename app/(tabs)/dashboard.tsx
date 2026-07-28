import { BalanceCard } from "@/components/dashboard/balance-card";
import { TransactionCard } from "@/components/dashboard/transaction-card";
import { WalletCard } from "@/components/dashboard/wallet-card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useThemeColor } from "@/lib/colors";
import { useRouter, useFocusEffect } from "expo-router";
import { useMemo, useCallback } from "react";
import { ScrollView, View, SectionList } from "react-native";
import { groupTransactionsByDate } from "@/lib/date-utils";

export default function Dashboard() {
  const route = useRouter();
  const primaryColor = useThemeColor("--primary");
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const totalBalance = useWalletStore((state) => state.totalBalance);
  const transactions = useTransactionStore((state) => state.transactions);
  const fetchTransactions = useTransactionStore(
    (state) => state.fetchTransactions,
  );
  const setEditingTransaction = useTransactionStore(
    (state) => state.setEditingTransaction,
  );

  useFocusEffect(
    useCallback(() => {
      fetchWallets();
      fetchTransactions();
    }, [fetchWallets, fetchTransactions])
  );

  const recentTransactions = useMemo(() => transactions.slice(0, 5), [transactions]);
  const groupedRecent = useMemo(() => groupTransactionsByDate(recentTransactions), [recentTransactions]);

  return (
    <View className="flex flex-1 px-3 bg-background text-foreground">
      <View className="px-2 pt-2">
        <BalanceCard
          balance={totalBalance}
          transactions={wallets[0]?.transactions || []}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="flex-row pl-2 mb-0"
      >
        {wallets?.length === 0 && (
          <Text className="text-center text-muted-foreground">
            No wallets found
          </Text>
        )}
        {wallets?.map((wallet) => (
          <WalletCard
            key={wallet.id}
            wallet={wallet as any}
          />
        ))}
      </ScrollView>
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
