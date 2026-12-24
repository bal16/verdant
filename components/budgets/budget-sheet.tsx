import { BottomSheetModal, BottomSheetScrollView, useBottomSheetModal } from "@gorhom/bottom-sheet";
import { zodResolver } from "@hookform/resolvers/zod";
import Ionicons from "@react-native-vector-icons/ionicons";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import { Pressable, useWindowDimensions, View } from "react-native";
import { z } from "zod";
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
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { createBudgetSchema } from "@/db/validation";
import { useBottomSheetBackHandler } from "@/hooks/useBottomSheetBackHandler";
import { useThemeColor } from "@/lib/colors";
import {
  convertDisplayToIdr,
  convertIdrToDisplay,
  getSymbol,
  sanitizeCurrencyInput,
} from "@/lib/currency-utils";
import { useBudgetStore } from "@/store/useBudgetStore";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useSettingsStore } from "@/store/useSettingsStore";

// startDate/endDate are derived from period in onSubmit, so they must not be
// required form fields; requiring them makes zodResolver block every submit.
const budgetFormSchema = createBudgetSchema
  .omit({ startDate: true, endDate: true, createdAt: true, updatedAt: true })
  .extend({
    amount: z.number().finite().positive({ error: "Budget amount must be greater than 0" }),
  });

type BudgetFormInput = z.infer<typeof budgetFormSchema>;

const calculateDatesForPeriod = (period: "daily" | "weekly" | "monthly") => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  if (period === "daily") {
    const end = new Date(start);
    end.setHours(23, 59, 59, 999);
    return { startDate: start, endDate: end };
  }

  if (period === "weekly") {
    // Start of week (Monday)
    const day = start.getDay();
    const diff = start.getDate() - day + (day === 0 ? -6 : 1);
    start.setDate(diff);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { startDate: start, endDate: end };
  }

  // Monthly
  start.setDate(1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
  return { startDate: start, endDate: end };
};

export const BudgetSheet = forwardRef<BottomSheetModal>((props, ref) => {
  const { t } = useTranslation();
  const { dismiss } = useBottomSheetModal();
  const sheetRef = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => sheetRef.current as BottomSheetModal);
  useBottomSheetBackHandler(sheetRef);
  const { height: windowHeight } = useWindowDimensions();
  const maxDynamicContentSize = Math.floor(windowHeight * 0.85);

  const budgets = useBudgetStore((state) => state.budgets);
  const editingBudget = useBudgetStore((state) => state.editingBudget);
  const setEditingBudget = useBudgetStore((state) => state.setEditingBudget);
  const createBudget = useBudgetStore((state) => state.createBudget);
  const updateBudget = useBudgetStore((state) => state.updateBudget);
  const deleteBudget = useBudgetStore((state) => state.deleteBudget);

  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  const displayCurrency = useSettingsStore((state) => state.displayCurrency);
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);

  const foregroundColor = useThemeColor("--foreground");

  const [deleteError, setDeleteError] = useState("");
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [amountText, setAmountText] = useState("");

  const availableCategories = useMemo(() => {
    // Only expense categories
    const expenses = categories.filter((c) => c.type === "expense");

    // If editing, allow the current budget's category, otherwise filter out categories that already have budgets
    if (editingBudget) {
      return expenses.map((c) => ({ label: c.name, value: c.id }));
    }

    const budgetCategoryIds = new Set(budgets.map((b) => b.categoryId));
    return expenses
      .filter((c) => !budgetCategoryIds.has(c.id))
      .map((c) => ({ label: c.name, value: c.id }));
  }, [categories, budgets, editingBudget]);

  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<BudgetFormInput>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: {
      categoryId: "",
      amount: 0,
      period: "monthly" as any,
    },
  });

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    if (editingBudget) {
      const displayAmount = convertIdrToDisplay(
        editingBudget.amount,
        displayCurrency,
        exchangeRate,
      );
      reset({
        categoryId: editingBudget.categoryId,
        amount: displayAmount,
        period: editingBudget.period as any,
      });
      setAmountText(String(displayAmount));
    } else {
      reset({
        categoryId: availableCategories[0]?.value || "",
        amount: 0,
        period: "monthly" as any,
      });
      setAmountText("");
    }
    setDeleteError("");
  }, [editingBudget, reset, availableCategories, displayCurrency, exchangeRate]);

  const onSubmit = (data: BudgetFormInput) => {
    let amountInIdr: number;
    try {
      amountInIdr = convertDisplayToIdr(data.amount, displayCurrency, exchangeRate);
    } catch (e) {
      setError("amount", {
        message: e instanceof Error ? e.message : "Invalid exchange rate",
      });
      return;
    }

    if (!Number.isInteger(amountInIdr) || amountInIdr <= 0) {
      setError("amount", { message: "Budget amount must be greater than 0" });
      return;
    }

    const { startDate, endDate } = calculateDatesForPeriod(data.period as any);
    const budgetData = {
      ...data,
      amount: amountInIdr,
      startDate,
      endDate,
    };

    if (editingBudget) {
      updateBudget(editingBudget.id, budgetData);
    } else {
      createBudget(budgetData);
    }
    dismiss();
  };

  const handleDelete = () => {
    if (!editingBudget) return;
    try {
      deleteBudget(editingBudget.id);
      setDeleteAlertOpen(false);
      dismiss();
    } catch (e: any) {
      setDeleteError(e.message || t("delete_budget_failed"));
      setDeleteAlertOpen(false);
    }
  };

  return (
    <>
      <BottomSheet
        ref={sheetRef}
        snapPoints={["85%"]}
        maxDynamicContentSize={maxDynamicContentSize}
        keyboardBehavior="extend"
        onDismiss={() => {
          setEditingBudget(null);
          setAmountText("");
          reset();
        }}
      >
        <BottomSheetScrollView className="flex-1 px-4 py-4" keyboardShouldPersistTaps="handled">
          <View className="flex-row items-center justify-between pt-2 pb-3 border-b border-border">
            <Text variant="h3" className="font-semibold">
              {editingBudget ? t("edit_budget") : t("new_budget")}
            </Text>
            <View className="flex-row items-center space-x-2">
              {editingBudget && (
                <Pressable
                  onPress={() => setDeleteAlertOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Delete budget"
                  className="p-2.5 rounded-full active:bg-muted"
                >
                  <Text className="text-destructive">
                    <Ionicons name="trash-outline" size={24} color="currentColor" />
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => dismiss()}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="p-2.5 rounded-full active:bg-muted"
              >
                <Ionicons name="close" size={24} color={foregroundColor} />
              </Pressable>
            </View>
          </View>
          {deleteError ? (
            <View className="p-3 mb-4 border rounded-lg bg-destructive/10 border-destructive/20">
              <Text className="text-sm font-medium text-destructive">{deleteError}</Text>
            </View>
          ) : null}

          {availableCategories.length === 0 && !editingBudget ? (
            <View className="items-center justify-center py-10">
              <Text className="text-center text-muted-foreground">{t("no_budget_categories")}</Text>
            </View>
          ) : (
            <View className="pb-8 space-y-6">
              {/* Category Field */}
              <View className="z-50 space-y-2">
                <Text className="text-sm font-medium">{t("category")}</Text>
                <Controller
                  control={control}
                  name="categoryId"
                  render={({ field: { onChange, value } }) => (
                    <Select
                      label="Category"
                      value={value || availableCategories[0]?.value}
                      onValueChange={onChange}
                      options={availableCategories}
                      className="w-full h-12 bg-card border-border"
                    />
                  )}
                />
                {errors.categoryId && (
                  <Text className="text-xs text-destructive">{errors.categoryId.message}</Text>
                )}
                {editingBudget && (
                  <Text className="mt-1 text-xs text-muted-foreground">
                    {t("budget_category_note")}
                  </Text>
                )}
              </View>

              {/* Amount Field */}
              <View className="space-y-2 -z-10">
                <Text className="text-sm font-medium">{t("limit_amount")}</Text>
                <Controller
                  control={control}
                  name="amount"
                  render={({ field: { onChange } }) => (
                    <Input
                      placeholder={displayCurrency === "IDR" ? "0" : "0.00"}
                      keyboardType="decimal-pad"
                      onChangeText={(val) => {
                        const sanitized = sanitizeCurrencyInput(val, displayCurrency);
                        setAmountText(sanitized);
                        const parsed = Number.parseFloat(sanitized);
                        onChange(Number.isFinite(parsed) ? parsed : 0);
                      }}
                      value={amountText}
                      className="w-full h-12 px-4 bg-card border-border"
                      leadingIcon={
                        <Text className="mr-2 text-muted-foreground">
                          {getSymbol(displayCurrency)}
                        </Text>
                      }
                    />
                  )}
                />
                {errors.amount && (
                  <Text className="text-xs text-destructive">{errors.amount.message}</Text>
                )}
              </View>

              {/* Period Field */}
              <View className="space-y-2 -z-20">
                <Text className="text-sm font-medium">{t("period")}</Text>
                <Controller
                  control={control}
                  name="period"
                  render={({ field: { onChange, value } }) => (
                    <Select
                      label="Period"
                      value={value || "monthly"}
                      onValueChange={onChange}
                      options={[
                        { label: t("daily"), value: "daily" },
                        { label: t("weekly"), value: "weekly" },
                        { label: t("monthly"), value: "monthly" },
                      ]}
                      className="w-full h-12 bg-card border-border"
                    />
                  )}
                />
                {errors.period && (
                  <Text className="text-xs text-destructive">{errors.period.message}</Text>
                )}
              </View>
            </View>
          )}
          {availableCategories.length > 0 || editingBudget ? (
            <View className="border-t border-border bg-card py-4">
              <Button
                size="lg"
                className="w-full h-14"
                textClassName="text-lg font-semibold text-primary-foreground"
                onPress={handleSubmit(onSubmit)}
              >
                {editingBudget ? t("update_budget") : t("create_budget")}
              </Button>
            </View>
          ) : null}
        </BottomSheetScrollView>
      </BottomSheet>

      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete_budget_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("delete_budget_message")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteAlertOpen(false)}>
              {t("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction onPress={handleDelete} className="bg-destructive">
              <Text className="font-medium text-destructive-foreground">{t("delete")}</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});

BudgetSheet.displayName = "BudgetSheet";
