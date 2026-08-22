import { create } from "zustand";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import { getCategories, type ICategory } from "@/services/category.service";

const logger = createLogger("CategoryStore");

interface CategoryState {
  categories: ICategory[];
  selectedMonth: number;
  selectedYear: number;
  error: string | null;
  setSelectedDate: (month: number, year: number) => void;
  fetchCategories: () => void;
  setError: (error: string | null) => void;
}

export const useCategoryStore = create<CategoryState>((set, get) => ({
  categories: [],
  selectedMonth: new Date().getMonth(),
  selectedYear: new Date().getFullYear(),
  error: null,
  setSelectedDate: (month, year) => {
    set({ selectedMonth: month, selectedYear: year });
    get().fetchCategories();
  },
  setError: (error) => set({ error }),
  fetchCategories: () => {
    try {
      const { selectedMonth, selectedYear } = get();
      const startDate = new Date(selectedYear, selectedMonth, 1);
      const endDate = new Date(selectedYear, selectedMonth + 1, 0, 23, 59, 59, 999);
      const categories = getCategories(startDate, endDate);
      set({ categories, error: null });
    } catch (error) {
      logger.error("Failed to fetch categories", { err: error, cause: error });
      set({ error: (error as Error).message });
    }
  },
}));

EventBus.on("sync:completed", () => useCategoryStore.getState().fetchCategories());
