import { create } from "zustand";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import {
  type CreateTransactionInput,
  createTransaction,
  deleteAllTransactions as deleteAllTransactionsService,
  deleteTransaction as deleteTransactionService,
  getTransactions,
  type ITransaction,
  updateTransaction as updateTransactionService,
} from "@/services/transaction.service";

const logger = createLogger("TransactionStore");

export interface TransactionFilters {
  walletId?: string;
  categoryId?: string;
  type?: "income" | "expense" | "transfer";
}

interface TransactionState {
  transactions: ITransaction[];
  dashboardTransactions: ITransaction[];
  fetchTransactions: () => void;
  fetchDashboardTransactions: () => void;
  addTransaction: (transaction: CreateTransactionInput) => void;
  updateTransaction: (id: ITransaction["id"], data: Partial<CreateTransactionInput>) => void;
  deleteTransaction: (id: ITransaction["id"]) => void;
  deleteAllTransactions: () => void;
  editingTransaction: ITransaction | null;
  setEditingTransaction: (transaction: ITransaction | null) => void;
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
      const { data, nextCursor } = getTransactions(20, undefined, currentMonth, filters);
      set({ transactions: data, cursor: nextCursor, hasMore: !!nextCursor, error: null });
    } catch (error) {
      logger.error("Failed to fetch transactions", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  fetchDashboardTransactions: () => {
    try {
      const { data } = getTransactions(10, undefined, new Date(), {});
      set({ dashboardTransactions: data, error: null });
    } catch (error) {
      logger.error("Failed to fetch dashboard transactions", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  loadMoreTransactions: () => {
    const state = get();
    if (!state.hasMore || !state.cursor) return;

    try {
      const { data, nextCursor } = getTransactions(
        20,
        state.cursor,
        state.currentMonth,
        state.filters,
      );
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
