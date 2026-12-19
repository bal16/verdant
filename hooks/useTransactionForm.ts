import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { createTransactionSchema } from "@/db/validation";
import {
  type Currency,
  convertDisplayToIdr,
  convertIdrToDisplay,
  getLocale,
  getSymbol,
} from "@/lib/currency-utils";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

export type TransactionType = "expense" | "income" | "transfer";

const formatTypedAmount = (raw: string, currency: Currency): string => {
  const locale = getLocale(currency);
  const hasDot = raw.includes(".");
  const [intPartRaw, fracPartRaw = ""] = raw.split(".");
  const intNum = Number(intPartRaw || "0");
  const formattedInt = Number.isFinite(intNum)
    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(intNum)
    : "0";
  if (!hasDot) return formattedInt;
  return `${formattedInt}.${fracPartRaw}`;
};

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
  const [discardAlertOpen, setDiscardAlertOpen] = useState(false);

  const parsedAmount = Number(amount);
  const isValid =
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    (transactionType === "transfer"
      ? !!selectedWalletId && !!targetWalletId && selectedWalletId !== targetWalletId
      : !!selectedCategory && !!selectedWalletId);

  // Closing the screen throws away everything typed, so compare against the
  // values the screen opened with instead of "is the amount non-zero".
  const initialAmount = initialTransaction
    ? convertIdrToDisplay(initialTransaction.amount, displayCurrency, exchangeRate).toString()
    : "0";
  const initialWalletId = initialTransaction ? initialTransaction.walletId : (wallets[0]?.id ?? "");
  const isDirty =
    amount !== initialAmount ||
    notes.trim() !== (initialTransaction?.notes?.trim() ?? "") ||
    transactionType !== (initialTransaction?.type ?? "expense") ||
    selectedCategory !== (initialTransaction?.categoryId ?? "") ||
    selectedWalletId !== initialWalletId ||
    targetWalletId !== (initialTransaction?.targetWalletId ?? "") ||
    transactionDate.getTime() !==
      (initialTransaction?.transactionDate ?? transactionDate).getTime();

  // --- Lifecycle ---
  useEffect(() => {
    if (initialTransaction) {
      const displayAmount = convertIdrToDisplay(
        initialTransaction.amount,
        displayCurrency,
        exchangeRate,
      );
      setAmount(displayAmount.toString());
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
  }, [initialTransaction, wallets, displayCurrency, exchangeRate]);

  useEffect(() => {
    fetchCategories();
    fetchWallets();
  }, [fetchCategories, fetchWallets]);

  // --- Handlers ---
  const handleNumpadPress = (key: string) => {
    setAmount((prev) => {
      if (key === "backspace") {
        return prev.length > 1 ? prev.slice(0, -1) : "0";
      }
      if (key === ".") {
        if (displayCurrency === "IDR" || prev.includes(".")) return prev;
        return `${prev}.`;
      }
      if (prev.includes(".")) {
        const [, frac = ""] = prev.split(".");
        const remaining = 2 - frac.length;
        if (remaining <= 0) return prev;
        return prev + key.slice(0, remaining);
      }
      if (prev === "0") {
        if (key === "00" || key === "0") return "0";
        return key;
      }
      return prev + key;
    });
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

  const handleDismiss = () => {
    if (isDirty) {
      setDiscardAlertOpen(true);
      return;
    }
    dismiss();
  };

  const handleSave = () => {
    let amountInIdr: number;
    try {
      amountInIdr = convertDisplayToIdr(Number(amount), displayCurrency, exchangeRate);
    } catch (e) {
      setValidationError(e instanceof Error ? e.message : "Invalid exchange rate");
      return;
    }

    const data = {
      amount: amountInIdr,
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
  const formattedNumber = formatTypedAmount(amount, displayCurrency);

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
      discardAlertOpen,
      isValid,
      isDirty,
      formattedNumber,
      currencySymbol,
      displayCurrency,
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
      setDiscardAlertOpen,
      handleNumpadPress,
      handleBackSpaceHold,
      handleTypeChange,
      handleSave,
      handleDelete,
      handleDismiss,
      dismiss,
    },
  };
}
