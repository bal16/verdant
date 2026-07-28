import React, { useMemo, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { View, SectionList, ActivityIndicator } from "react-native";
import { Text } from "@/components/ui/text";
import { useTransactionStore } from "@/store/useTransactionStore";
import { groupTransactionsByDate } from "@/lib/date-utils";
import { TransactionCard } from "@/components/dashboard/transaction-card";
import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { SafeAreaView } from "react-native-safe-area-context";

const Transactions = () => {
  const transactions = useTransactionStore((state) => state.transactions);
  const loadMoreTransactions = useTransactionStore((state) => state.loadMoreTransactions);
  const fetchTransactions = useTransactionStore((state) => state.fetchTransactions);
  const hasMore = useTransactionStore((state) => state.hasMore);
  const setEditingTransaction = useTransactionStore((state) => state.setEditingTransaction);

  useFocusEffect(
    useCallback(() => {
      fetchTransactions();
    }, [fetchTransactions])
  );

  const groupedTransactions = useMemo(() => groupTransactionsByDate(transactions), [transactions]);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <SectionList
        className="px-4 py-2"
        sections={groupedTransactions}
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
        onEndReached={loadMoreTransactions}
        onEndReachedThreshold={0.5}
        ListFooterComponent={hasMore ? <ActivityIndicator className="my-4" color="#888" /> : null}
        ListEmptyComponent={
          <Text className="text-center mt-10 text-muted-foreground">
            No transactions found
          </Text>
        }
      />
    </SafeAreaView>
  );
};

export default Transactions;
