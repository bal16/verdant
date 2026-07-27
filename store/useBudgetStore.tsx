import {
  createBudget,
  getBudgets,
  type createBudgetDTO,
  type IBudget,
} from "@/services/budget.service";
import { create } from "zustand";

interface BudgetState {
  budgets: IBudget[];
  fetchBudgets: () => void;
  setBudget: (data: createBudgetDTO) => void;
}

export const useBudgetStore = create<BudgetState>((set) => ({
  budgets: [],
  fetchBudgets: () => {
    const budgets = getBudgets();
    set({ budgets });
  },
  setBudget: (data) => {
    const newBudget = createBudget(data);
    set((state) => ({ budgets: [...state.budgets, newBudget] }));
  },
}));
