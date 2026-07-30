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
import { createTransactionSchema } from "@/db/validation";
import { cn } from "@/lib/utils";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useWalletStore } from "@/store/useWalletStore";
import Ionicons, {
  type IoniconsIconName,
} from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { Numpad, numpadKeys } from "@/components/numpad";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";

type TransactionType = "expense" | "income" | "transfer";

const formatHumanDate = (date: Date) => {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

export default function AddTransactionScreen() {
  const router = useRouter();

  // --- Store selectors ---
  const initialTransaction = useTransactionStore(
    (state) => state.editingTransaction,
  );
  const setEditingTransaction = useTransactionStore(
    (state) => state.setEditingTransaction,
  );
  const addTransaction = useTransactionStore((state) => state.addTransaction);
  const updateTransaction = useTransactionStore(
    (state) => state.updateTransaction,
  );
  const deleteTransaction = useTransactionStore(
    (state) => state.deleteTransaction,
  );

  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);

  // --- Form state ---
  const [amount, setAmount] = useState("0");
  const [transactionType, setTransactionType] =
    useState<TransactionType>("expense");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [targetWalletId, setTargetWalletId] = useState("");
  const [notes, setNotes] = useState("");
  const [transactionDate, setTransactionDate] = useState(new Date());

  // --- Category filtering by transaction type ---
  const filteredCategories = categories.filter(
    (c) => c.type === transactionType,
  );
  const initialCategories = filteredCategories.slice(0, 4);
  const collapsibleCategories = filteredCategories.slice(4);

  // --- Validation ---
  const [validationError, setValidationError] = useState<string | null>(null);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const isValid =
    amount !== "0" &&
    (transactionType === "transfer"
      ? !!selectedWalletId &&
      !!targetWalletId &&
      selectedWalletId !== targetWalletId
      : !!selectedCategory && !!selectedWalletId);

  // --- Numpad handlers ---
  const handleNumpadPress = (key: string) => {
    if (key === "backspace") {
      setAmount((prev) => (prev.length > 1 ? prev.slice(0, -1) : "0"));
    } else if (amount === "0" && key !== "00") {
      setAmount(key);
    } else if (amount !== "0") {
      setAmount((prev) => prev + key);
    }
  };

  const handleBackSpaceHold = () => setAmount("0");

  const handleTypeChange = (type: TransactionType) => {
    setTransactionType(type);
    setSelectedCategory("");
  };

  const dismiss = () => {
    setEditingTransaction(null);
    router.back();
  };

  const handleSave = () => {
    const data = {
      amount: Number(amount),
      categoryId: transactionType === "transfer" ? null : selectedCategory,
      type: transactionType,
      walletId: selectedWalletId,
      targetWalletId: transactionType === "transfer" ? targetWalletId : null,
      notes: notes.trim() !== "" ? notes.trim() : null,
      transactionDate: transactionDate,
    };

    const result = createTransactionSchema.safeParse(data);
    if (!result.success) {
      const firstError = result.error.issues[0];
      setValidationError(firstError?.message ?? "Invalid input");
      return;
    }

    setValidationError(null);
    if (initialTransaction) {
      updateTransaction(initialTransaction.id, result.data);
    } else {
      addTransaction(result.data);
    }

    dismiss();
  };

  const handleDelete = () => {
    if (initialTransaction) {
      deleteTransaction(initialTransaction.id);
      setDeleteAlertOpen(false);
      dismiss();
    }
  };

  const displayCurrency = useSettingsStore((state) => state.displayCurrency);
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);
  
  const convertedAmount = Number(amount) * exchangeRate;
  const formattedNumber = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
    maximumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
  }).format(convertedAmount);

  const currencySymbol = displayCurrency === "USD" ? "$" : displayCurrency === "EUR" ? "€" : "Rp";

  useEffect(() => {
    if (initialTransaction) {
      setAmount(initialTransaction.amount.toString());
      setTransactionType(initialTransaction.type);
      setSelectedCategory(initialTransaction.categoryId ?? "");
      setSelectedWalletId(initialTransaction.walletId);
      setTargetWalletId(initialTransaction.targetWalletId ?? "");
      setNotes(initialTransaction.notes || "");
      setTransactionDate(initialTransaction.transactionDate ?? new Date());
    } else {
      setAmount("0");
      setSelectedCategory("");
      setSelectedWalletId(wallets[0]?.id ?? "");
      setTargetWalletId("");
      setNotes("");
      setTransactionType("expense");
      setTransactionDate(new Date());
    }
  }, [initialTransaction, wallets]);

  useEffect(() => {
    fetchCategories();
    fetchWallets();
  }, [fetchCategories, fetchWallets]);

  return (
    <View className="flex-1 bg-background">
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 pt-4 pb-3 border-b border-border">
          <View className="flex-row items-center">
            <Text variant="h3" className="mr-2 font-semibold">
              {initialTransaction ? "Edit" : "New"}
            </Text>
            <View className="flex-row p-1 bg-muted/50 rounded-xl">
              {[
                { label: "Expense", value: "expense" },
                { label: "Income", value: "income" },
                { label: "Transfer", value: "transfer" },
              ].map((type) => (
                <Pressable
                  key={type.value}
                  onPress={() => handleTypeChange(type.value as TransactionType)}
                  className={`px-3 py-1.5 rounded-lg ${
                    transactionType === type.value
                      ? transactionType === "expense"
                        ? "bg-expense"
                        : transactionType === "income"
                        ? "bg-income"
                        : "bg-primary"
                      : "bg-transparent"
                  }`}
                >
                  <Text
                    className={`text-sm font-medium ${
                      transactionType === type.value
                        ? "text-white"
                        : "text-muted-foreground"
                    }`}
                  >
                    {type.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View className="flex-row items-center space-x-2">
            {initialTransaction && (
              <Pressable
                onPress={() => setDeleteAlertOpen(true)}
                className="p-2 rounded-full active:bg-muted"
              >
                <Text className="text-destructive">
                  <Ionicons
                    name="trash-outline"
                    size={24}
                    color="currentColor"
                  />
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => dismiss()}
              className="p-2 rounded-full active:bg-muted"
            >
              <Text className="text-muted-foreground">
                <Ionicons name="close" size={24} color="currentColor" />
              </Text>
            </Pressable>
          </View>
        </View>

        <View className="flex-1">
          <ScrollView keyboardShouldPersistTaps="handled">
            {/* Amount Display */}
            <View className="items-center py-6 border-b border-border">
              <View className="flex-row items-baseline space-x-2">
                <Text className={`text-2xl font-semibold ${
                    transactionType === "expense"
                      ? "text-expense"
                      : transactionType === "income"
                      ? "text-income"
                      : "text-primary"
                  }`}>
                  {currencySymbol}
                </Text>
                <View className="flex-row items-center space-x-1">
                  <Text className={`text-5xl font-bold tracking-tight ${
                    transactionType === "expense"
                      ? "text-expense"
                      : transactionType === "income"
                      ? "text-income"
                      : "text-primary"
                  }`} style={{ fontVariant: ["tabular-nums"] }}>
                    {formattedNumber}
                  </Text>
                  {/* Blinking cursor */}
                  <ReanimatedBlink>
                    <View className={`w-[2px] h-10 rounded-full ${
                      transactionType === "expense"
                        ? "bg-expense"
                        : transactionType === "income"
                        ? "bg-income"
                        : "bg-primary"
                    }`} />
                  </ReanimatedBlink>
                </View>
              </View>

              {/* Notes and Date — Side-by-side */}
              <View className="flex-row items-center mt-6 space-x-2 w-72">
                <DatePicker
                  value={transactionDate}
                  onChange={setTransactionDate}
                  formatDate={formatHumanDate}
                  className="bg-transparent border-border px-3 min-h-[44px] w-[120px]"
                />
                <Input
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Note..."
                  placeholderTextColor="#9ca3af"
                  returnKeyType="done"
                  className="flex-1 px-4 min-h-[44px] text-sm border rounded-lg border-border"
                  leadingIcon={
                    <Text className="mr-3 text-muted-foreground">
                      <Ionicons
                        name="pencil-outline"
                        size={16}
                        color="currentColor"
                      />
                    </Text>
                  }
                />
              </View>
              {validationError && (
                <Text className="mt-2 text-sm font-medium text-red-500">
                  {validationError}
                </Text>
              )}
            </View>

            {/* Wallets */}
            <View className="px-4 py-4">
              <Text className="mb-3 text-sm font-semibold tracking-wider uppercase text-muted-foreground">
                {transactionType === "transfer" ? "From Wallet" : "Wallet"}
              </Text>
              <View className="flex-row flex-wrap gap-3">
                {wallets.map((wallet) => (
                  <Pressable
                    key={wallet.id}
                    onPress={() => setSelectedWalletId(wallet.id)}
                    className={`flex-row items-center px-4 py-2 rounded-xl border ${selectedWalletId === wallet.id
                        ? "bg-primary/15 border-primary"
                        : "bg-card border-border"
                      }`}
                  >
                    <Text
                      className={`mr-2 ${selectedWalletId === wallet.id
                          ? "text-primary"
                          : "text-muted-foreground"
                        }`}
                    >
                      <Ionicons
                        name={wallet.icon as IoniconsIconName}
                        size={18}
                        color="currentColor"
                      />
                    </Text>
                    <Text
                      className={`font-medium ${selectedWalletId === wallet.id
                          ? "text-primary"
                          : "text-foreground"
                        }`}
                    >
                      {wallet.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {transactionType === "transfer" && (
              <View className="px-4 pb-4">
                <Text className="mb-3 text-sm font-semibold tracking-wider uppercase text-muted-foreground">
                  To Wallet
                </Text>
                <View className="flex-row flex-wrap gap-3">
                  {wallets.map((wallet) => (
                    <Pressable
                      key={`target-${wallet.id}`}
                      onPress={() => setTargetWalletId(wallet.id)}
                      className={`flex-row items-center px-4 py-2 rounded-xl border ${targetWalletId === wallet.id
                          ? "bg-primary/15 border-primary"
                          : "bg-card border-border"
                        }`}
                    >
                      <Text
                        className={`mr-2 ${targetWalletId === wallet.id
                            ? "text-primary"
                            : "text-muted-foreground"
                          }`}
                      >
                        <Ionicons
                          name={wallet.icon as IoniconsIconName}
                          size={18}
                          color="currentColor"
                        />
                      </Text>
                      <Text
                        className={`font-medium ${targetWalletId === wallet.id
                            ? "text-primary"
                            : "text-foreground"
                          }`}
                      >
                        {wallet.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Categories */}
            {transactionType !== "transfer" && (
              <View className="px-4 pb-6">
                <Collapsible>
                  <View className="flex-row items-center justify-between mb-3">
                    <Text className="text-sm font-semibold tracking-wider uppercase text-muted-foreground">
                      Category
                    </Text>
                    {collapsibleCategories.length > 0 && (
                      <CollapsibleTrigger>
                        <Text className="font-semibold text-primary">More</Text>
                      </CollapsibleTrigger>
                    )}
                  </View>

                  {filteredCategories.length === 0 && (
                    <Text className="py-4 text-sm text-center text-muted-foreground">
                      No categories found.
                    </Text>
                  )}

                  <View className="flex-row flex-wrap justify-center gap-4">
                    {initialCategories.map((category) => (
                      <Pressable
                        key={category.id}
                        onPress={() => setSelectedCategory(category.id)}
                        className="items-center w-20 space-y-2"
                      >
                        <View
                          className={`size-14 items-center justify-center rounded-2xl border-2 ${selectedCategory === category.id
                              ? "bg-primary/20 border-primary"
                              : "bg-card border-transparent"
                            }`}
                        >
                          <Text
                            className={
                              selectedCategory === category.id
                                ? "text-primary"
                                : "text-muted-foreground"
                            }
                          >
                            <Ionicons
                              name={category.icon as IoniconsIconName}
                              size={28}
                              color="currentColor"
                            />
                          </Text>
                        </View>
                        <Text
                          className={cn(
                            "text-center",
                            `text-xs font-semibold ${selectedCategory === category.id
                              ? "text-primary"
                              : "text-muted-foreground"
                            }`,
                          )}
                        >
                          {category.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <CollapsibleContent>
                    <View className="flex-row flex-wrap justify-center gap-4 mt-4">
                      {collapsibleCategories.map((category) => (
                        <Pressable
                          key={category.id}
                          onPress={() => setSelectedCategory(category.id)}
                          className="items-center w-20 space-y-2"
                        >
                          <View
                            className={`size-14 items-center justify-center rounded-2xl border-2 ${selectedCategory === category.id
                                ? "bg-primary/20 border-primary"
                                : "bg-card border-transparent"
                              }`}
                          >
                            <Text
                              className={
                                selectedCategory === category.id
                                  ? "text-primary"
                                  : "text-muted-foreground"
                              }
                            >
                              <Ionicons
                                name={category.icon as IoniconsIconName}
                                size={28}
                                color="currentColor"
                              />
                            </Text>
                          </View>
                          <Text
                            className={`text-xs font-semibold ${selectedCategory === category.id
                                ? "text-primary"
                                : "text-muted-foreground"
                              }`}
                          >
                            {category.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </CollapsibleContent>
                </Collapsible>
              </View>
            )}
          </ScrollView>
        </View>

        {/* Numpad & Save Button */}
        <View className="px-1 pt-1 bg-card/60">
          <View className="flex-row flex-wrap items-center justify-center">
            {numpadKeys.map((key) => (
              <Numpad
                key={key}
                name={key}
                onPress={() => handleNumpadPress(key)}
                onLongPress={handleBackSpaceHold}
              />
            ))}
          </View>

          <View className="p-4 pb-8 bg-card">
            <Button
              size="lg"
              className="w-full h-14 active:scale-[0.98]"
              textClassName="text-lg font-semibold"
              disabled={!isValid}
              onPress={handleSave}
            >
              {transactionType === "expense"
                ? "Save Expense"
                : transactionType === "income"
                  ? "Save Income"
                  : "Save Transfer"}
            </Button>
          </View>
        </View>
      </KeyboardAvoidingView>

      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this transaction?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onPress={() => setDeleteAlertOpen(false)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onPress={handleDelete}
              className="bg-destructive"
            >
              <Text className="font-medium text-destructive-foreground">
                Delete
              </Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </View>
  );
}

const ReanimatedBlink = ({ children }: { children: ReactNode }) => {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.1, { duration: 500 }), -1, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
};
