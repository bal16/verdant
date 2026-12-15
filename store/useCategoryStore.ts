import { create } from "zustand";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import {
  createCategory as createCategoryRecord,
  deleteCategory as deleteCategoryRecord,
  getCategories,
  type Category,
  updateCategory as updateCategoryRecord,
} from "@/services/category.service";
import type { CreateCategoryInput } from "@/db/validation";

const logger = createLogger("CategoryStore");

interface CategoryState {
  categories: Category[];
  editingCategory: Category | null;
  selectedMonth: number;
  selectedYear: number;
  error: string | null;
  setSelectedDate: (month: number, year: number) => void;
  fetchCategories: () => void;
  setEditingCategory: (category: Category | null) => void;
  createCategory: (data: CreateCategoryInput) => void;
  updateCategory: (id: string, data: Partial<CreateCategoryInput>) => void;
  deleteCategory: (id: string) => void;
  setError: (error: string | null) => void;
}

export const useCategoryStore = create<CategoryState>((set, get) => ({
  categories: [],
  editingCategory: null,
  selectedMonth: new Date().getMonth(),
  selectedYear: new Date().getFullYear(),
  error: null,
  setEditingCategory: (category) => set({ editingCategory: category }),
  createCategory: (data) => {
    createCategoryRecord(data);
    get().fetchCategories();
  },
  updateCategory: (id, data) => {
    updateCategoryRecord(id, data);
    get().fetchCategories();
  },
  deleteCategory: (id) => {
    deleteCategoryRecord(id);
    get().fetchCategories();
  },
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
