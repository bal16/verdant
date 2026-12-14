import { create } from "zustand";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import {
  type CreateBudgetInput,
  createBudget,
  deleteBudget as deleteBudgetService,
  getBudgets,
  type IBudget,
  updateBudget as updateBudgetService,
} from "@/services/budget.service";

const logger = createLogger("BudgetStore");

interface BudgetState {
  budgets: IBudget[];
  editingBudget: IBudget | null;
  error: string | null;
  setEditingBudget: (budget: IBudget | null) => void;
  setError: (error: string | null) => void;
  fetchBudgets: () => void;
  createBudget: (data: CreateBudgetInput) => void;
  updateBudget: (id: string, data: Partial<CreateBudgetInput>) => void;
  deleteBudget: (id: string) => void;
}

export const useBudgetStore = create<BudgetState>((set) => ({
  budgets: [],
  editingBudget: null,
  error: null,
  setEditingBudget: (budget) => set({ editingBudget: budget }),
  setError: (error) => set({ error }),
  fetchBudgets: () => {
    try {
      const budgets = getBudgets();
      set({ budgets, error: null });
    } catch (error) {
      logger.error("Failed to fetch budgets", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  createBudget: (data) => {
    try {
      const newBudget = createBudget(data);
      set((state) => ({ budgets: [...state.budgets, newBudget], error: null }));
    } catch (error) {
      logger.error("Failed to create budget", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  updateBudget: (id, data) => {
    try {
      const updated = updateBudgetService(id, data);
      set((state) => ({
        budgets: state.budgets.map((b) => (b.id === id ? updated : b)),
        error: null,
      }));
    } catch (error) {
      logger.error("Failed to update budget", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
  deleteBudget: (id) => {
    try {
      deleteBudgetService(id);
      set((state) => ({
        budgets: state.budgets.filter((b) => b.id !== id),
        error: null,
      }));
    } catch (error) {
      logger.error("Failed to delete budget", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
}));

EventBus.on("sync:completed", () => useBudgetStore.getState().fetchBudgets());
