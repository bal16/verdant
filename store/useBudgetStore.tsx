import { create } from "zustand";
import {
  type CreateBudgetInput,
  createBudget,
  deleteBudget as deleteBudgetService,
  getBudgets,
  type IBudget,
  updateBudget as updateBudgetService,
} from "@/services/budget.service";
import { EventBus } from "@/lib/event-bus";

interface BudgetState {
  budgets: IBudget[];
  editingBudget: IBudget | null;
  setEditingBudget: (budget: IBudget | null) => void;
  fetchBudgets: () => void;
  createBudget: (data: CreateBudgetInput) => void;
  updateBudget: (id: string, data: Partial<CreateBudgetInput>) => void;
  deleteBudget: (id: string) => void;
}

export const useBudgetStore = create<BudgetState>((set) => ({
  budgets: [],
  editingBudget: null,
  setEditingBudget: (budget) => set({ editingBudget: budget }),
  fetchBudgets: () => {
    const budgets = getBudgets();
    set({ budgets });
  },
  createBudget: (data) => {
    const newBudget = createBudget(data);
    set((state) => ({ budgets: [...state.budgets, newBudget] }));
  },
  updateBudget: (id, data) => {
    const updated = updateBudgetService(id, data);
    set((state) => ({
      budgets: state.budgets.map((b) => (b.id === id ? updated : b)),
    }));
  },
  deleteBudget: (id) => {
    deleteBudgetService(id);
    set((state) => ({
      budgets: state.budgets.filter((b) => b.id !== id),
    }));
  },
}));

EventBus.on("sync:completed", () => useBudgetStore.getState().fetchBudgets());
