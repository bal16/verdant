import {
  createTransaction,
  deleteTransaction as deleteTransactionService,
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
  editingTransaction: ITransaction | null;
  setEditingTransaction: (transaction: ITransaction | null) => void;
}

export const useTransactionStore = create<TransactionState>((set) => ({
  transactions: [],
  editingTransaction: null,
  setEditingTransaction: (transaction) => set({ editingTransaction: transaction }),
  fetchTransactions: () => {
    const transactions = getTransactions();
    set({ transactions });
  },
  addTransaction: (transaction) => {
    const newTransaction = createTransaction(transaction);
    set((state) => ({ transactions: [...state.transactions, newTransaction] }));
  },
  updateTransaction: (id, data) => {
    const updated = updateTransactionService(id, data);
    set((state) => ({
      transactions: state.transactions.map((t) =>
        t.id === id ? updated : t,
      ),
    }));
  },
  deleteTransaction: (id) => {
    deleteTransactionService(id);
    set((state) => ({
      transactions: state.transactions.filter(
        (transaction) => transaction.id !== id,
      ),
    }));
  },
}));
