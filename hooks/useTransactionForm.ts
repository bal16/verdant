import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { createTransactionSchema } from "@/db/validation";
import { getLocale, getSymbol } from "@/lib/currency-utils";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

export type TransactionType = "expense" | "income" | "transfer";

export function useTransactionForm() {
  const router = useRouter();

  // --- Store selectors ---
  const initialTransaction = useTransactionStore((state) => state.editingTransaction);
  const setEditingTransaction = useTransactionStore((state) => state.setEditingTransaction);
  const addTransaction = useTransactionStore((state) => state.addTransaction);
  const updateTransaction = useTransactionStore((state) => state.updateTransaction);
  const deleteTransaction = useTransactionStore((state) => state.deleteTransaction);

  const categories = useCategoryStore((state) => state.categories);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  const wallets = useWalletStore((state) => state.wallets);
  const fetchWallets = useWalletStore((state) => state.fetchWallets);

  const displayCurrency = useSettingsStore((state) => state.displayCurrency);
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);

  // --- Form state ---
  const [amount, setAmount] = useState("0");
  const [transactionType, setTransactionType] = useState<TransactionType>("expense");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [targetWalletId, setTargetWalletId] = useState("");
  const [notes, setNotes] = useState("");
  const [transactionDate, setTransactionDate] = useState(new Date());

  // --- Validation ---
  const [validationError, setValidationError] = useState<string | null>(null);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);

  const isValid =
    amount !== "0" &&
    (transactionType === "transfer"
      ? !!selectedWalletId && !!targetWalletId && selectedWalletId !== targetWalletId
      : !!selectedCategory && !!selectedWalletId);

  // --- Lifecycle ---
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

  // --- Handlers ---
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

  // --- Formatted Currency ---
  const convertedAmount =
    displayCurrency === "IDR"
      ? Math.round(Number(amount) * exchangeRate)
      : Math.round(Number(amount) * exchangeRate * 100) / 100;
  const formattedNumber = new Intl.NumberFormat(getLocale(displayCurrency), {
    minimumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
    maximumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
  }).format(convertedAmount);

  const currencySymbol = getSymbol(displayCurrency);

  return {
    state: {
      amount,
      transactionType,
      selectedCategory,
      selectedWalletId,
      targetWalletId,
      notes,
      transactionDate,
      validationError,
      deleteAlertOpen,
      isValid,
      formattedNumber,
      currencySymbol,
      initialTransaction,
      categories,
      wallets,
    },
    actions: {
      setAmount,
      setNotes,
      setTransactionDate,
      setSelectedCategory,
      setSelectedWalletId,
      setTargetWalletId,
      setDeleteAlertOpen,
      handleNumpadPress,
      handleBackSpaceHold,
      handleTypeChange,
      handleSave,
      handleDelete,
      dismiss,
    },
  };
}
