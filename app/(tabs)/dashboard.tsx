import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SectionList, View } from "react-native";
import { TransactionCard } from "@/components/dashboard/transaction-card";
import { UnifiedBalanceCard } from "@/components/dashboard/unified-balance-card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { groupTransactionsByDate } from "@/lib/date-utils";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";
import { useSettingsStore } from "@/store/useSettingsStore";

export default function Dashboard() {
  const { t } = useTranslation();
  const route = useRouter();
  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);
  const totalBalance = useWalletStore((state) => state.totalBalance);
  const isBalanceHidden = useWalletStore((state) => state.isBalanceHidden);
  const toggleBalanceHidden = useWalletStore((state) => state.toggleBalanceHidden);

  const dashboardTransactions = useTransactionStore((state) => state.dashboardTransactions);
  const fetchDashboardTransactions = useTransactionStore(
    (state) => state.fetchDashboardTransactions,
  );
  const setEditingTransaction = useTransactionStore((state) => state.setEditingTransaction);
  const transactionError = useTransactionStore((state) => state.error);
  const walletError = useWalletStore((state) => state.error);

  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardTransactions();
    fetchWallets();
  }, [fetchDashboardTransactions, fetchWallets]);

  const displayTransactions = useMemo(() => {
    if (!selectedWalletId) return dashboardTransactions;
    return dashboardTransactions.filter(
      (t) => t.walletId === selectedWalletId || t.targetWalletId === selectedWalletId,
    );
  }, [dashboardTransactions, selectedWalletId]);

  const language = useSettingsStore((s) => s.language);

  const groupedRecent = useMemo(
    () =>
      groupTransactionsByDate(displayTransactions.slice(0, 5), language, {
        today: t("today"),
        yesterday: t("yesterday"),
      }),
    [displayTransactions, language, t],
  );

  const displayBalance = selectedWalletId
    ? wallets.find((w) => w.id === selectedWalletId)?.balance || 0
    : totalBalance;

  const hasLoadError = Boolean(transactionError || walletError);
  const handleRetryLoad = () => {
    fetchDashboardTransactions();
    fetchWallets();
  };

  return (
    <View className="flex flex-1 px-3 bg-background text-foreground">
      <View className="px-2 pt-3 pb-1">
        <Text variant="h3" className="font-bold">
          {t("tab_dashboard")}
        </Text>
      </View>
      <View className="mb-2">
        <UnifiedBalanceCard
          balance={displayBalance}
          transactions={displayTransactions}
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
        <Button variant="ghost" className="h-11 px-3" onPress={() => route.push("/transactions")}>
          {t("view_all")}
        </Button>
      </View>
      {hasLoadError && groupedRecent.length > 0 ? (
        <View className="flex-row items-center justify-between px-4 py-2 mb-2 mx-2 rounded-xl bg-destructive/10">
          <Text className="text-sm text-destructive">{t("error_load_transactions")}</Text>
          <Button variant="outline" size="sm" onPress={handleRetryLoad}>
            {t("onboarding_retry")}
          </Button>
        </View>
      ) : null}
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
              name: item.notes || item.category?.name || t("untitled_transaction"),
              category: item.category?.name || t("uncategorized"),
              icon: item.category?.icon as IoniconsIconName,
            }}
          />
        )}
        renderSectionHeader={({ section: { title } }) => (
          <Text className="mt-6 mb-3 ml-1 text-sm font-medium text-muted-foreground">{title}</Text>
        )}
        ListEmptyComponent={
          hasLoadError ? (
            <View className="mt-10 items-center gap-3 px-4">
              <Text className="text-center text-destructive">{t("error_load_transactions")}</Text>
              <Button variant="outline" onPress={handleRetryLoad}>
                {t("onboarding_retry")}
              </Button>
            </View>
          ) : (
            <View className="mt-10 items-center gap-3 px-4">
              <Text className="text-center text-muted-foreground">
                {t("no_transactions_found")}
              </Text>
              <Button variant="outline" onPress={() => route.push("/add-transaction")}>
                {t("add_transaction")}
              </Button>
            </View>
          )
        }
      />
    </View>
  );
}
