import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { createTransactionSchema } from "@/db/validation";
import {
  type Currency,
  convertDisplayToIdr,
  convertIdrToDisplay,
  getLocale,
  getSymbol,
} from "@/lib/currency-utils";
import { createLogger } from "@/lib/logger";
import type { PendingDraft } from "@/modules/verdant-notification-listener";
import { consumeDraft, ignoreDraft } from "@/modules/verdant-notification-listener";
import { findPossibleDuplicateTransactions } from "@/services/transaction.service";
import type { PossibleDuplicateTransaction } from "@/services/transaction.service";
import { useCategoryStore } from "@/store/useCategoryStore";
import { useNotificationDraftStore } from "@/store/useNotificationDraftStore";
import { useNotificationWalletMapStore } from "@/store/useNotificationWalletMapStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useWalletStore } from "@/store/useWalletStore";

export type TransactionType = "expense" | "income" | "transfer";

const logger = createLogger("TransactionForm");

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

type UseTransactionFormOptions = {
  prefillDraft?: PendingDraft | null;
};

export function useTransactionForm(options: UseTransactionFormOptions = {}) {
  const { prefillDraft = null } = options;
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
  const clearPendingDraft = useNotificationDraftStore((state) => state.clearPendingDraft);
  const walletMap = useNotificationWalletMapStore((state) => state.mapping);

  // --- Form state ---
  const [amount, setAmount] = useState("0");
  const [transactionType, setTransactionType] = useState<TransactionType>("expense");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [targetWalletId, setTargetWalletId] = useState("");
  const [notes, setNotes] = useState("");
  const [transactionDate, setTransactionDate] = useState(new Date());

  // --- Validation / dialogs ---
  const [validationError, setValidationError] = useState<string | null>(null);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [discardAlertOpen, setDiscardAlertOpen] = useState(false);
  const [duplicateAlertOpen, setDuplicateAlertOpen] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<PossibleDuplicateTransaction[]>([]);
  const [duplicateOverride, setDuplicateOverride] = useState(false);
  const [appliedDraftId, setAppliedDraftId] = useState<string | null>(null);

  const parsedAmount = Number(amount);
  const isValid =
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    (transactionType === "transfer"
      ? !!selectedWalletId && !!targetWalletId && selectedWalletId !== targetWalletId
      : !!selectedCategory && !!selectedWalletId);

  const draftBaseline = useMemo(() => {
    if (!prefillDraft) return null;
    const mappedWalletId = walletMap[prefillDraft.pkg];
    const suggestedWalletId = wallets.some((wallet) => wallet.id === mappedWalletId)
      ? mappedWalletId
      : (wallets[0]?.id ?? "");
    return {
      amount: convertIdrToDisplay(prefillDraft.amount, displayCurrency, exchangeRate).toString(),
      notes: prefillDraft.merchant ?? "",
      transactionType: prefillDraft.type as TransactionType,
      selectedCategory: "",
      selectedWalletId: suggestedWalletId,
      targetWalletId: "",
      transactionDate: new Date(prefillDraft.transactionDate).getTime(),
    };
  }, [prefillDraft, displayCurrency, exchangeRate, walletMap, wallets]);

  // Closing the screen throws away everything typed, so compare against the
  // values the screen opened with instead of "is the amount non-zero".
  const initialAmount = initialTransaction
    ? convertIdrToDisplay(initialTransaction.amount, displayCurrency, exchangeRate).toString()
    : (draftBaseline?.amount ?? "0");
  const initialWalletId = initialTransaction
    ? initialTransaction.walletId
    : (draftBaseline?.selectedWalletId ?? wallets[0]?.id ?? "");
  const initialNotes = initialTransaction?.notes?.trim() ?? draftBaseline?.notes.trim() ?? "";
  const initialType = initialTransaction?.type ?? draftBaseline?.transactionType ?? "expense";
  const initialCategory = initialTransaction?.categoryId ?? draftBaseline?.selectedCategory ?? "";
  const initialTargetWallet =
    initialTransaction?.targetWalletId ?? draftBaseline?.targetWalletId ?? "";
  const initialDateTime = initialTransaction?.transactionDate
    ? initialTransaction.transactionDate.getTime()
    : (draftBaseline?.transactionDate ?? transactionDate.getTime());

  const isDirty =
    amount !== initialAmount ||
    notes.trim() !== initialNotes ||
    transactionType !== initialType ||
    selectedCategory !== initialCategory ||
    selectedWalletId !== initialWalletId ||
    targetWalletId !== initialTargetWallet ||
    transactionDate.getTime() !== initialDateTime;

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
      setAppliedDraftId(null);
      return;
    }

    if (prefillDraft) {
      // Apply draft only once per draft id so user edits are not overwritten.
      if (appliedDraftId === prefillDraft.id) return;
      const displayAmount = convertIdrToDisplay(prefillDraft.amount, displayCurrency, exchangeRate);
      setAmount(displayAmount.toString());
      setTransactionType(prefillDraft.type);
      setSelectedCategory("");
      const mappedWalletId = walletMap[prefillDraft.pkg];
      setSelectedWalletId(
        wallets.some((wallet) => wallet.id === mappedWalletId)
          ? mappedWalletId
          : (wallets[0]?.id ?? ""),
      );
      setTargetWalletId("");
      setNotes(prefillDraft.merchant || "");
      setTransactionDate(new Date(prefillDraft.transactionDate));
      setValidationError(null);
      setDuplicateOverride(false);
      setDuplicateMatches([]);
      setDuplicateAlertOpen(false);
      setAppliedDraftId(prefillDraft.id);
      return;
    }

    setAmount("0");
    setSelectedCategory("");
    setSelectedWalletId(wallets[0]?.id ?? "");
    setTargetWalletId("");
    setNotes("");
    setTransactionType("expense");
    setTransactionDate(new Date());
    setAppliedDraftId(null);
  }, [
    initialTransaction,
    prefillDraft,
    walletMap,
    wallets,
    displayCurrency,
    exchangeRate,
    appliedDraftId,
  ]);

  // If draft arrives before wallets are loaded, fill default wallet once available.
  useEffect(() => {
    if (initialTransaction || !prefillDraft) return;
    if (!selectedWalletId && wallets[0]?.id) {
      setSelectedWalletId(wallets[0].id);
    }
  }, [initialTransaction, prefillDraft, selectedWalletId, wallets]);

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

  const clearDraftState = () => {
    clearPendingDraft();
  };

  const dismiss = (options?: { draftConsumed?: boolean }) => {
    if (prefillDraft?.id && !initialTransaction && !options?.draftConsumed) {
      try {
        ignoreDraft(prefillDraft.id);
      } catch (err) {
        logger.warn("Failed to ignore notification draft on dismiss", {
          err,
          cause: err,
          draftId: prefillDraft.id,
        });
      }
    }
    setEditingTransaction(null);
    clearDraftState();
    router.back();
  };

  const discardDraftAndDismiss = () => {
    setDuplicateAlertOpen(false);
    dismiss();
  };

  const handleDismiss = () => {
    if (isDirty) {
      setDiscardAlertOpen(true);
      return;
    }
    dismiss();
  };

  const commitSave = (options?: { overrideDuplicate?: boolean }) => {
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

    const shouldCheckDuplicate =
      !!prefillDraft?.id &&
      !initialTransaction &&
      !options?.overrideDuplicate &&
      !duplicateOverride;
    if (shouldCheckDuplicate) {
      try {
        const matches = findPossibleDuplicateTransactions({
          type: result.data.type,
          amount: result.data.amount,
          merchant: result.data.notes ?? "",
          transactionDate: result.data.transactionDate ?? transactionDate,
        });
        if (matches.length > 0) {
          setDuplicateMatches(matches);
          setDuplicateAlertOpen(true);
          return;
        }
      } catch (err) {
        // Do not block save on duplicate-check failure; log and continue.
        logger.warn("Duplicate check failed; continuing with save", {
          err,
          cause: err,
          draftId: prefillDraft?.id,
        });
      }
    }

    setValidationError(null);
    if (initialTransaction) {
      updateTransaction(initialTransaction.id, result.data);
    } else {
      addTransaction(result.data);
    }

    let draftConsumed = false;
    if (prefillDraft?.id && !initialTransaction) {
      try {
        consumeDraft(prefillDraft.id);
        draftConsumed = true;
      } catch (err) {
        logger.warn("Failed to consume notification draft after save", {
          err,
          cause: err,
          draftId: prefillDraft.id,
        });
      }
    }

    dismiss({ draftConsumed });
  };

  const handleSave = () => {
    commitSave();
  };

  const confirmSaveAnyway = () => {
    setDuplicateAlertOpen(false);
    setDuplicateOverride(true);
    commitSave({ overrideDuplicate: true });
  };

  const discardDuplicateDraft = () => {
    discardDraftAndDismiss();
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
      duplicateAlertOpen,
      duplicateMatches,
      isValid,
      isDirty,
      formattedNumber,
      currencySymbol,
      displayCurrency,
      initialTransaction,
      prefillDraft,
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
      setDuplicateAlertOpen,
      handleNumpadPress,
      handleBackSpaceHold,
      handleTypeChange,
      handleSave,
      confirmSaveAnyway,
      discardDuplicateDraft,
      handleDelete,
      handleDismiss,
      dismiss,
    },
  };
}
