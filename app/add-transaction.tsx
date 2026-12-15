import Ionicons from "@react-native-vector-icons/ionicons";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Numpad, numpadKeys } from "@/components/transactions/numpad";
import { AmountDisplay } from "@/components/transactions/amount-display";
import { CategorySelector } from "@/components/transactions/category-selector";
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
                onPress={() => actions.dismiss()}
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
          <View className="flex-row p-1 bg-muted/50 rounded-xl">
            {[
              { label: t("expense"), value: "expense" },
              { label: t("income"), value: "income" },
              { label: t("transfer"), value: "transfer" },
            ].map((type) => (
              <Pressable
                key={type.value}
                onPress={() => actions.handleTypeChange(type.value as TransactionType)}
                accessibilityRole="radio"
                accessibilityState={{ selected: state.transactionType === type.value }}
                accessibilityLabel={type.label}
                className={`flex-1 min-h-11 items-center justify-center px-3 rounded-lg ${
                  state.transactionType === type.value
                    ? state.transactionType === "expense"
                      ? "bg-expense"
                      : state.transactionType === "income"
                        ? "bg-income"
                        : "bg-primary"
                    : "bg-transparent"
                }`}
              >
                <Text
                  className={`text-sm font-medium ${
                    state.transactionType === type.value
                      ? state.transactionType === "expense"
                        ? "text-white"
                        : "text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {type.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View className="flex-1">
          <ScrollView keyboardShouldPersistTaps="handled">
            <AmountDisplay
              transactionType={state.transactionType}
              currencySymbol={state.currencySymbol}
              formattedNumber={state.formattedNumber}
              transactionDate={state.transactionDate}
              setTransactionDate={actions.setTransactionDate}
              notes={state.notes}
              setNotes={actions.setNotes}
              validationError={state.validationError}
            />

            <WalletSelector
              transactionType={state.transactionType}
              wallets={state.wallets}
              selectedWalletId={state.selectedWalletId}
              setSelectedWalletId={actions.setSelectedWalletId}
              targetWalletId={state.targetWalletId}
              setTargetWalletId={actions.setTargetWalletId}
            />

            <CategorySelector
              transactionType={state.transactionType}
              categories={state.categories}
              selectedCategory={state.selectedCategory}
              setSelectedCategory={actions.setSelectedCategory}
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

          <View className="p-4 pb-8 bg-card">
            <Button
              size="lg"
              className="w-full h-14 active:scale-[0.98]"
              textClassName="text-lg font-semibold"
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
