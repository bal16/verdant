import { create } from "zustand";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import {
  type CreateTransactionInput,
  createTransaction,
  deleteAllTransactions as deleteAllTransactionsService,
  deleteTransaction as deleteTransactionService,
  getTransactions,
  type Transaction,
  updateTransaction as updateTransactionService,
} from "@/services/transaction.service";
import { useBudgetStore } from "@/store/useBudgetStore";

const logger = createLogger("TransactionStore");

export interface TransactionFilters {
  walletId?: string;
  categoryId?: string;
  type?: "income" | "expense" | "transfer";
  dateFrom?: Date;
  dateTo?: Date;
}

interface TransactionState {
  transactions: Transaction[];
  dashboardTransactions: Transaction[];
  dashboardWalletId: string | null;
  fetchTransactions: () => void;
  fetchDashboardTransactions: (walletId?: string | null) => void;
  addTransaction: (transaction: CreateTransactionInput) => void;
  updateTransaction: (id: Transaction["id"], data: Partial<CreateTransactionInput>) => void;
  deleteTransaction: (id: Transaction["id"]) => void;
  deleteAllTransactions: () => void;
  editingTransaction: Transaction | null;
  setEditingTransaction: (transaction: Transaction | null) => void;
  hasMore: boolean;
  cursor: { transactionDate: Date; id: string } | null;
  loadMoreTransactions: () => void;
  currentMonth: Date;
  setMonth: (date: Date) => void;
  filters: TransactionFilters;
  setFilters: (filters: TransactionFilters) => void;
  lastUpdated: number;
  error: string | null;
  setError: (error: string | null) => void;
}

export const useTransactionStore = create<TransactionState>((set, get) => ({
  transactions: [],
  dashboardTransactions: [],
  dashboardWalletId: null,
  hasMore: true,
  cursor: null,
  editingTransaction: null,
  setEditingTransaction: (transaction) => set({ editingTransaction: transaction }),
  currentMonth: new Date(),
  setMonth: (date) => {
    set({ currentMonth: date, cursor: null });
    get().fetchTransactions();
  },
  filters: {},
  setFilters: (filters) => {
    set({ filters, cursor: null });
    get().fetchTransactions();
  },
  fetchTransactions: () => {
    try {
      const { currentMonth, filters } = get();
      const month = filters.dateFrom || filters.dateTo ? undefined : currentMonth;
      const { data, nextCursor } = getTransactions(20, undefined, month, filters);
      set({ transactions: data, cursor: nextCursor, hasMore: !!nextCursor, error: null });
    } catch (error) {
      logger.error("Failed to fetch transactions", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  fetchDashboardTransactions: (walletId) => {
    try {
      // No month scope: recency must not depend on the current-month batch, and
      // the wallet filter is applied in the query (walletId or targetWalletId).
      const effectiveWalletId = walletId !== undefined ? walletId : get().dashboardWalletId;
      const { data } = getTransactions(
        5,
        undefined,
        undefined,
        effectiveWalletId ? { walletId: effectiveWalletId } : {},
      );
      set({ dashboardTransactions: data, dashboardWalletId: effectiveWalletId, error: null });
    } catch (error) {
      logger.error("Failed to fetch dashboard transactions", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  loadMoreTransactions: () => {
    const state = get();
    if (!state.hasMore || !state.cursor) return;

    try {
      const month = state.filters.dateFrom || state.filters.dateTo ? undefined : state.currentMonth;
      const { data, nextCursor } = getTransactions(20, state.cursor, month, state.filters);
      set({
        transactions: [...state.transactions, ...data],
        cursor: nextCursor,
        hasMore: !!nextCursor,
        error: null,
      });
    } catch (error) {
      logger.error("Failed to load more transactions", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  lastUpdated: Date.now(),
  error: null,
  setError: (error) => set({ error }),
  addTransaction: (transaction) => {
    try {
      createTransaction(transaction);
      set({ lastUpdated: Date.now(), error: null });
      get().fetchTransactions();
      get().fetchDashboardTransactions();
      useBudgetStore.getState().fetchBudgets();
    } catch (error) {
      logger.error("Failed to add transaction", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  updateTransaction: (id, data) => {
    try {
      const updated = updateTransactionService(id, data);
      set((state) => ({
        lastUpdated: Date.now(),
        error: null,
        transactions: state.transactions.map((t) => (t.id === id ? updated : t)),
        dashboardTransactions: state.dashboardTransactions.map((t) => (t.id === id ? updated : t)),
      }));
      useBudgetStore.getState().fetchBudgets();
    } catch (error) {
      logger.error("Failed to update transaction", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  deleteTransaction: (id) => {
    try {
      deleteTransactionService(id);
      set((state) => ({
        lastUpdated: Date.now(),
        error: null,
        transactions: state.transactions.filter((t) => t.id !== id),
        dashboardTransactions: state.dashboardTransactions.filter((t) => t.id !== id),
      }));
      useBudgetStore.getState().fetchBudgets();
    } catch (error) {
      logger.error("Failed to delete transaction", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  deleteAllTransactions: () => {
    try {
      deleteAllTransactionsService();
      set({
        lastUpdated: Date.now(),
        error: null,
        transactions: [],
        dashboardTransactions: [],
      });
      useBudgetStore.getState().fetchBudgets();
    } catch (error) {
      logger.error("Failed to delete all transactions", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
}));

EventBus.on("sync:completed", () => {
  useTransactionStore.getState().fetchTransactions();
  useTransactionStore.getState().fetchDashboardTransactions();
});
