import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface NotificationWalletMapState {
  /** package name -> wallet id (one package maps to one wallet at a time). */
  mapping: Record<string, string>;
  setWalletForPackage: (pkg: string, walletId: string | null) => void;
  clearMapping: () => void;
}

export const useNotificationWalletMapStore = create<NotificationWalletMapState>()(
  persist(
    (set) => ({
      mapping: {},
      setWalletForPackage: (pkg, walletId) =>
        set((state) => {
          const next = { ...state.mapping };
          if (walletId) next[pkg] = walletId;
          else delete next[pkg];
          return { mapping: next };
        }),
      clearMapping: () => set({ mapping: {} }),
    }),
    {
      name: "notification-wallet-map-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ mapping: state.mapping }),
    },
  ),
);
