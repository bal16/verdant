import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type Language = "en" | "id";
type Currency = "IDR" | "USD" | "EUR";

interface SettingsState {
  language: Language;
  displayCurrency: Currency;
  exchangeRate: number;
  setLanguage: (lang: Language) => void;
  setDisplayCurrency: (currency: Currency) => void;
  setExchangeRate: (rate: number) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: "en",
      displayCurrency: "IDR",
      exchangeRate: 1.0,
      setLanguage: (lang) => set({ language: lang }),
      setDisplayCurrency: (curr) => set({ displayCurrency: curr }),
      setExchangeRate: (rate) => set({ exchangeRate: rate }),
    }),
    {
      name: "settings-storage",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
