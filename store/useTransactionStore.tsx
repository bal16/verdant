import { create } from "zustand";
import {
  type CreateTransactionInput,
  createTransaction,
  deleteAllTransactions as deleteAllTransactionsService,
  deleteTransaction as deleteTransactionService,
  getTransactions,
  type ITransaction,
  updateTransaction as updateTransactionService,
} from "@/services/transaction.service";
import { EventBus } from "@/lib/event-bus";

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
    const { currentMonth, filters } = get();
    const { data, nextCursor } = getTransactions(20, undefined, currentMonth, filters);
    set({ transactions: data, cursor: nextCursor, hasMore: !!nextCursor });
  },
  fetchDashboardTransactions: () => {
    const { data } = getTransactions(10, undefined, new Date(), {});
    set({ dashboardTransactions: data });
  },
  loadMoreTransactions: () => {
    const state = get();
    if (!state.hasMore || !state.cursor) return;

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
    });
  },
  lastUpdated: Date.now(),
  addTransaction: (transaction) => {
    createTransaction(transaction);
    set({ lastUpdated: Date.now() });
    get().fetchTransactions();
    get().fetchDashboardTransactions();
  },
  updateTransaction: (id, data) => {
    const updated = updateTransactionService(id, data);
    set((state) => ({
      lastUpdated: Date.now(),
      transactions: state.transactions.map((t) => (t.id === id ? updated : t)),
      dashboardTransactions: state.dashboardTransactions.map((t) => (t.id === id ? updated : t)),
    }));
  },
  deleteTransaction: (id) => {
    deleteTransactionService(id);
    set((state) => ({
      lastUpdated: Date.now(),
      transactions: state.transactions.filter((t) => t.id !== id),
      dashboardTransactions: state.dashboardTransactions.filter((t) => t.id !== id),
    }));
  },
  deleteAllTransactions: () => {
    deleteAllTransactionsService();
    set({
      lastUpdated: Date.now(),
      transactions: [],
      dashboardTransactions: [],
    });
  },
}));

EventBus.on("sync:completed", () => {
  useTransactionStore.getState().fetchTransactions();
  useTransactionStore.getState().fetchDashboardTransactions();
});
