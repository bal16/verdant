import Ionicons, { type IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmountDisplay } from "@/components/transactions/amount-display";
import { CategorySelector } from "@/components/transactions/category-selector";
import { Numpad, numpadKeys } from "@/components/transactions/numpad";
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
import { useThemeColor } from "@/lib/colors";
import { convertIdrToDisplay, getLocale } from "@/lib/currency-utils";
import { getLayoutScale } from "@/lib/layout-scale";
import { getDraft } from "@/modules/verdant-notification-listener";
import { useNotificationDraftStore } from "@/store/useNotificationDraftStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { cn } from "@/lib/utils";

interface TypeChipOption {
  value: TransactionType;
  label: string;
  icon: IoniconsIconName;
  chipClassName: string;
  textClassName: string;
}

export default function AddTransactionScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ draftId?: string }>();
  const router = useRouter();
  const draftId = typeof params.draftId === "string" ? params.draftId : undefined;
  const pendingDraft = useNotificationDraftStore((s) => s.pendingDraft);
  const prefillDraft = useMemo(() => {
    if (!draftId) return null;
    if (pendingDraft?.id === draftId) return pendingDraft;
    try {
      return getDraft(draftId);
    } catch {
      return null;
    }
  }, [draftId, pendingDraft]);
  const missingDraft = !!draftId && !prefillDraft;
  const { state, actions } = useTransactionForm({ prefillDraft });
  const exchangeRate = useSettingsStore((s) => s.exchangeRate);
  const insets = useSafeAreaInsets();
  const layoutScale = getLayoutScale();
  const mutedColor = useThemeColor("--muted-foreground");
  const destructiveColor = useThemeColor("--destructive");

  const firstDuplicate = state.duplicateMatches[0];
  const duplicateSummary = firstDuplicate
    ? (() => {
        const displayAmount = convertIdrToDisplay(
          firstDuplicate.amount,
          state.displayCurrency,
          exchangeRate,
        );
        const locale = getLocale(state.displayCurrency);
        const formattedAmount = new Intl.NumberFormat(locale, {
          maximumFractionDigits: 2,
        }).format(displayAmount);
        const date = new Date(firstDuplicate.transactionDate).toLocaleDateString();
        const merchant = firstDuplicate.notes?.trim() || t("untitled_transaction");
        return t("quick_insert_duplicate_summary", {
          type: t(firstDuplicate.type),
          amount: `${state.currencySymbol}${formattedAmount}`,
          date,
          merchant,
        });
      })()
    : "";
  // IDR amounts are whole rupiah, other currencies need a decimal key instead of 00.
  const numpadKeysForCurrency =
    state.displayCurrency === "IDR"
      ? numpadKeys
      : numpadKeys.map((key) => (key === "00" ? "." : key));

  const typeOptions: TypeChipOption[] = [
    {
      value: "expense",
      label: t("expense"),
      icon: "trending-down-outline",
      chipClassName: "border-expense bg-expense/10",
      textClassName: "text-expense",
    },
    {
      value: "income",
      label: t("income"),
      icon: "trending-up-outline",
      chipClassName: "border-primary bg-primary/10",
      textClassName: "text-primary",
    },
    {
      value: "transfer",
      label: t("transfer"),
      icon: "swap-horizontal-outline",
      chipClassName: "border-foreground bg-secondary",
      textClassName: "text-foreground",
    },
  ];

  // The hint names the next missing step so the disabled Save never stands
  // without an explanation.
  const amountValue = Number(state.amount);
  const hasAmount = Number.isFinite(amountValue) && amountValue > 0;
  let hint: string;
  if (!hasAmount) {
    hint = t("enter_amount");
  } else if (state.transactionType === "transfer") {
    if (!state.selectedWalletId) hint = t("pick_from_wallet");
    else if (!state.targetWalletId) hint = t("pick_to_wallet");
    else if (state.selectedWalletId === state.targetWalletId) hint = t("pick_different_to_wallet");
    else hint = `${state.currencySymbol}${state.formattedNumber} · ${t("transfer")}`;
  } else if (!state.selectedCategory) {
    hint = t("pick_category");
  } else if (!state.selectedWalletId) {
    hint = t("pick_wallet");
  } else {
    hint = `${state.currencySymbol}${state.formattedNumber} · ${t(state.transactionType)}`;
  }

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 pt-2 pb-1">
          <Text className="text-lg font-semibold">
            {state.initialTransaction ? t("transaction_edit") : t("transaction_new")}
          </Text>
          <View className="flex-row items-center gap-1">
            {state.initialTransaction && (
              <Pressable
                onPress={() => actions.setDeleteAlertOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Delete transaction"
                className="rounded-full p-2 active:bg-muted"
              >
                <Ionicons name="trash-outline" size={20} color={destructiveColor} />
              </Pressable>
            )}
            <Pressable
              onPress={actions.handleDismiss}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="rounded-full p-2 active:bg-muted"
            >
              <Ionicons name="close" size={20} color={mutedColor} />
            </Pressable>
          </View>
        </View>

        {/* Type chips */}
        <View
          className="mt-1.5 flex-row justify-center gap-2"
          accessibilityRole="radiogroup"
          accessibilityLabel="Transaction type"
        >
          {typeOptions.map((option) => {
            const isSelected = state.transactionType === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => actions.handleTypeChange(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={option.label}
                style={{ height: Math.round(36 * layoutScale) }}
                className={cn(
                  "flex-row items-center gap-1.5 rounded-full border px-3",
                  isSelected ? option.chipClassName : "border-border",
                )}
              >
                <Text className={isSelected ? option.textClassName : "text-muted-foreground"}>
                  <Ionicons name={option.icon} size={16} color="currentColor" />
                </Text>
                <Text
                  className={cn(
                    "text-[13px] font-medium",
                    isSelected ? option.textClassName : "text-muted-foreground",
                  )}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {missingDraft ? (
          <View className="mx-4 mt-2 rounded-xl border border-border bg-muted/40 px-3 py-2">
            <Text className="text-[13px] text-muted-foreground">
              {t("quick_insert_draft_missing")}
            </Text>
          </View>
        ) : null}

        <AmountDisplay
          transactionType={state.transactionType}
          currencySymbol={state.currencySymbol}
          formattedNumber={state.formattedNumber}
          validationError={state.validationError}
          scale={layoutScale}
        />

        {/* Selection body: horizontal strips only, no vertical scroll */}
        <View className="px-4">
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

          <TransactionMeta
            transactionDate={state.transactionDate}
            setTransactionDate={actions.setTransactionDate}
            notes={state.notes}
            setNotes={actions.setNotes}
          />
        </View>

        <View className="flex-1" />

        {/* Numpad, hint, and Save */}
        <View className="px-1 pt-0.5">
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

          <View
            className="px-4 pt-1"
            style={{ paddingBottom: Math.max(insets.bottom, Math.round(16 * layoutScale)) }}
          >
            <Text className="mb-1.5 text-center text-[13px] text-muted-foreground">{hint}</Text>
            <Button
              size="lg"
              className={cn(
                "w-full h-12 py-0 active:scale-[0.98]",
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
            <AlertDialogAction onPress={() => actions.dismiss()} className="bg-destructive">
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

      <AlertDialog open={state.duplicateAlertOpen} onOpenChange={actions.setDuplicateAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("quick_insert_duplicate_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("quick_insert_duplicate_message")}
              {duplicateSummary ? `\n\n${duplicateSummary}` : ""}
              {state.duplicateMatches.length > 1
                ? `\n${t("quick_insert_duplicate_more", { count: state.duplicateMatches.length - 1 })}`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col items-stretch gap-2">
            <AlertDialogCancel
              onPress={() => {
                actions.setDuplicateAlertOpen(false);
                if (firstDuplicate) {
                  router.push({
                    pathname: "/(tabs)/transactions",
                    params: {
                      reviewQuery: firstDuplicate.notes?.trim() ?? "",
                      reviewDate: String(new Date(firstDuplicate.transactionDate).getTime()),
                    },
                  });
                }
              }}
              className="w-full"
            >
              {t("quick_insert_duplicate_review")}
            </AlertDialogCancel>
            <AlertDialogAction onPress={actions.confirmSaveAnyway} className="w-full">
              <Text className="font-medium text-primary-foreground">
                {t("quick_insert_duplicate_save_anyway")}
              </Text>
            </AlertDialogAction>
            <AlertDialogAction
              onPress={actions.discardDuplicateDraft}
              className="w-full bg-destructive"
            >
              <Text className="font-medium text-destructive-foreground">
                {t("quick_insert_duplicate_discard_draft")}
              </Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}
