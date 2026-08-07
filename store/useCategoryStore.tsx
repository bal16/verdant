import { create } from "zustand";
import { getCategories, type ICategory } from "@/services/category.service";
import { EventBus } from "@/lib/event-bus";

interface CategoryState {
  categories: ICategory[];
  selectedMonth: number;
  selectedYear: number;
  setSelectedDate: (month: number, year: number) => void;
  fetchCategories: () => void;
}

export const useCategoryStore = create<CategoryState>((set, get) => ({
  categories: [],
  selectedMonth: new Date().getMonth(),
  selectedYear: new Date().getFullYear(),
  setSelectedDate: (month, year) => {
    set({ selectedMonth: month, selectedYear: year });
    get().fetchCategories();
  },
  fetchCategories: () => {
    const { selectedMonth, selectedYear } = get();
    const startDate = new Date(selectedYear, selectedMonth, 1);
    const endDate = new Date(selectedYear, selectedMonth + 1, 0, 23, 59, 59, 999);
    const categories = getCategories(startDate, endDate);
    set({ categories });
  },
}));

EventBus.on("sync:completed", () => useCategoryStore.getState().fetchCategories());
