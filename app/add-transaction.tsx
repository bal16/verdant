import Ionicons from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Numpad, numpadKeys } from "@/components/transactions/numpad";
import { AmountDisplay } from "@/components/transactions/amount-display";
import { CategorySelector } from "@/components/transactions/category-selector";
import { TransactionMeta } from "@/components/transactions/transaction-meta";
import { WalletSelector } from "@/components/transactions/wallet-selector";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { type TransactionType, useTransactionForm } from "@/hooks/useTransactionForm";
import { cn } from "@/lib/utils";

export default function AddTransactionScreen() {
  const { t } = useTranslation();
  const { state, actions } = useTransactionForm();
  // IDR amounts are whole rupiah, other currencies need a decimal key instead of 00.
  const numpadKeysForCurrency =
    state.displayCurrency === "IDR"
      ? numpadKeys
      : numpadKeys.map((key) => (key === "00" ? "." : key));

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View className="px-4 pt-4 pb-3 border-b border-border">
          <View className="flex-row items-center justify-between mb-3">
            <Text variant="h3" className="font-semibold">
              {state.initialTransaction ? t("transaction_edit") : t("transaction_new")}
            </Text>
            <View className="flex-row items-center space-x-2">
              {state.initialTransaction && (
                <Pressable
                  onPress={() => actions.setDeleteAlertOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Delete transaction"
                  className="p-2.5 rounded-full active:bg-muted"
                >
                  <Text className="text-destructive">
                    <Ionicons name="trash-outline" size={24} color="currentColor" />
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={actions.handleDismiss}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="p-2.5 rounded-full active:bg-muted"
              >
                <Text className="text-muted-foreground">
                  <Ionicons name="close" size={24} color="currentColor" />
                </Text>
              </Pressable>
            </View>
          </View>
          <SegmentedControl<TransactionType>
            value={state.transactionType}
            onChange={(value) => actions.handleTypeChange(value)}
            options={[
              {
                label: t("expense"),
                value: "expense",
                icon: "trending-down-outline",
                activeClassName: "bg-expense/15 border-expense/40",
                activeTextClassName: "text-expense",
              },
              {
                label: t("income"),
                value: "income",
                icon: "trending-up-outline",
                activeClassName: "bg-income/15 border-income/40",
                activeTextClassName: "text-income",
              },
              {
                label: t("transfer"),
                value: "transfer",
                icon: "swap-horizontal-outline",
                activeClassName: "bg-primary/15 border-primary/40",
                activeTextClassName: "text-primary",
              },
            ]}
          />
        </View>

        {/* The amount stays outside the scroll view so the typed number is
            always visible while picking a category or wallet. */}
        <AmountDisplay
          transactionType={state.transactionType}
          currencySymbol={state.currencySymbol}
          formattedNumber={state.formattedNumber}
          validationError={state.validationError}
        />

        <View className="flex-1">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 16 }}
          >
            <TransactionMeta
              transactionDate={state.transactionDate}
              setTransactionDate={actions.setTransactionDate}
              notes={state.notes}
              setNotes={actions.setNotes}
            />

            <CategorySelector
              transactionType={state.transactionType}
              categories={state.categories}
              selectedCategory={state.selectedCategory}
              setSelectedCategory={actions.setSelectedCategory}
            />

            <WalletSelector
              transactionType={state.transactionType}
              wallets={state.wallets}
              selectedWalletId={state.selectedWalletId}
              setSelectedWalletId={actions.setSelectedWalletId}
              targetWalletId={state.targetWalletId}
              setTargetWalletId={actions.setTargetWalletId}
            />
          </ScrollView>
        </View>

        {/* Numpad & Save Button */}
        <View className="px-1 pt-1 bg-card/60">
          <View className="flex-row flex-wrap items-center justify-center">
            {numpadKeysForCurrency.map((key) => (
              <Numpad
                key={key}
                name={key}
                onPress={() => actions.handleNumpadPress(key)}
                onLongPress={actions.handleBackSpaceHold}
              />
            ))}
          </View>

          <View className="px-4 pt-3 pb-6 bg-card">
            {!state.isValid && !state.validationError ? (
              <Text variant="small" className="mb-2 text-center text-muted-foreground">
                {t("enter_amount")}
              </Text>
            ) : null}
            <Button
              size="lg"
              className={cn(
                "w-full h-12 active:scale-[0.98]",
                !state.isValid && "bg-muted opacity-100",
              )}
              textClassName={cn("text-lg font-semibold", !state.isValid && "text-muted-foreground")}
              disabled={!state.isValid}
              onPress={actions.handleSave}
            >
              {state.transactionType === "expense"
                ? t("save_expense")
                : state.transactionType === "income"
                  ? t("save_income")
                  : t("save_transfer")}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>

      <AlertDialog open={state.discardAlertOpen} onOpenChange={actions.setDiscardAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("discard_changes_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("discard_changes_message")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => actions.setDiscardAlertOpen(false)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onPress={actions.dismiss} className="bg-destructive">
              <Text className="font-medium text-destructive-foreground">{t("discard")}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={state.deleteAlertOpen} onOpenChange={actions.setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete_transaction_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("delete_transaction_message")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => actions.setDeleteAlertOpen(false)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onPress={actions.handleDelete} className="bg-destructive">
              <Text className="font-medium text-destructive-foreground">{t("delete")}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
