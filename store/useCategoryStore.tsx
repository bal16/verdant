import { getCategories, type ICategory } from "@/services/category.service";
import { create } from "zustand";

interface CategoryState {
  categories: ICategory[];
  fetchCategories: () => void;
}

export const useCategoryStore = create<CategoryState>((set) => ({
  categories: [],
  fetchCategories: () => {
    const categories = getCategories();
    set({ categories });
  },
}));
