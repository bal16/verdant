import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type Language = "en" | "id";
type Currency = "IDR" | "USD" | "EUR";

interface SettingsState {
  language: Language;
  displayCurrency: Currency;
  exchangeRate: number;
  lastRateUpdatedAt: number | null;
  isAppLockEnabled: boolean;
  setLanguage: (lang: Language) => void;
  setDisplayCurrency: (currency: Currency) => void;
  setExchangeRate: (rate: number, timestamp?: number) => void;
  setIsAppLockEnabled: (v: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      language: "en",
      displayCurrency: "IDR",
      exchangeRate: 1.0,
      lastRateUpdatedAt: null,
      isAppLockEnabled: false,
      setLanguage: (lang) => set({ language: lang }),
      setDisplayCurrency: (curr) => set({ displayCurrency: curr }),
      setExchangeRate: (rate, timestamp) =>
        set({ exchangeRate: rate, lastRateUpdatedAt: timestamp ?? Date.now() }),
      setIsAppLockEnabled: (v) => set({ isAppLockEnabled: v }),
    }),
    {
      name: "settings-storage",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
