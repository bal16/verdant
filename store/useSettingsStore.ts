import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark" | "system";
export type Language = "en" | "id";
export type Currency = "IDR" | "USD" | "EUR";

interface SettingsState {
  theme: ThemeMode;
  language: Language;
  displayCurrency: Currency;
  exchangeRate: number;
  lastRateUpdatedAt: number | null;
  isAppLockEnabled: boolean;
  hasCompletedOnboarding: boolean;
  _hasHydrated: boolean;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: Language) => void;
  setDisplayCurrency: (currency: Currency) => void;
  setExchangeRate: (rate: number, timestamp?: number) => void;
  setIsAppLockEnabled: (v: boolean) => void;
  setHasCompletedOnboarding: (v: boolean) => void;
  setHasHydrated: (v: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "system",
      language: "en",
      displayCurrency: "IDR",
      exchangeRate: 1.0,
      lastRateUpdatedAt: null,
      isAppLockEnabled: false,
      hasCompletedOnboarding: false,
      _hasHydrated: false,
      setTheme: (theme) => set({ theme }),
      setLanguage: (lang) => set({ language: lang }),
      setDisplayCurrency: (curr) => set({ displayCurrency: curr }),
      setExchangeRate: (rate, timestamp) =>
        set({ exchangeRate: rate, lastRateUpdatedAt: timestamp ?? Date.now() }),
      setIsAppLockEnabled: (v) => set({ isAppLockEnabled: v }),
      setHasCompletedOnboarding: (v) => set({ hasCompletedOnboarding: v }),
      setHasHydrated: (v) => set({ _hasHydrated: v }),
    }),
    {
      name: "settings-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        theme: state.theme,
        language: state.language,
        displayCurrency: state.displayCurrency,
        exchangeRate: state.exchangeRate,
        lastRateUpdatedAt: state.lastRateUpdatedAt,
        isAppLockEnabled: state.isAppLockEnabled,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
