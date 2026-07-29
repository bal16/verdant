import {
  createTransaction,
  deleteTransaction as deleteTransactionService,
  deleteAllTransactions as deleteAllTransactionsService,
  getTransactions,
  updateTransaction as updateTransactionService,
  type CreateTransactionInput,
  type ITransaction,
} from "@/services/transaction.service";
import { create } from "zustand";

interface TransactionState {
  transactions: ITransaction[];
  fetchTransactions: () => void;
  addTransaction: (transaction: CreateTransactionInput) => void;
  updateTransaction: (
    id: ITransaction["id"],
    data: Partial<CreateTransactionInput>,
  ) => void;
  deleteTransaction: (id: ITransaction["id"]) => void;
  deleteAllTransactions: () => void;
  editingTransaction: ITransaction | null;
  setEditingTransaction: (transaction: ITransaction | null) => void;
  hasMore: boolean;
  cursor: { transactionDate: Date; id: string } | null;
  loadMoreTransactions: () => void;
}

export const useTransactionStore = create<TransactionState>((set, get) => ({
  transactions: [],
  hasMore: true,
  cursor: null,
  editingTransaction: null,
  setEditingTransaction: (transaction) => set({ editingTransaction: transaction }),
  fetchTransactions: () => {
    const { data, nextCursor } = getTransactions(20);
    set({ transactions: data, cursor: nextCursor, hasMore: !!nextCursor });
  },
  loadMoreTransactions: () => {
    const state = get();
    if (!state.hasMore || !state.cursor) return;
    
    const { data, nextCursor } = getTransactions(20, state.cursor);
    set({ 
      transactions: [...state.transactions, ...data], 
      cursor: nextCursor, 
      hasMore: !!nextCursor 
    });
  },
  addTransaction: (transaction) => {
    createTransaction(transaction);
    get().fetchTransactions();
  },
  updateTransaction: (id, data) => {
    updateTransactionService(id, data);
    get().fetchTransactions();
  },
  deleteTransaction: (id) => {
    deleteTransactionService(id);
    get().fetchTransactions();
  },
  deleteAllTransactions: () => {
    deleteAllTransactionsService();
    get().fetchTransactions();
  },
}));
