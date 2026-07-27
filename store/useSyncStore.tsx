import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: string | null;
  triggerMockSync: () => Promise<void>;
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      isSyncing: false,
      lastSyncedAt: null,

      triggerMockSync: async () => {
        set({ isSyncing: true });
        await new Promise((resolve) => setTimeout(resolve, 1500));

        set({
          isSyncing: false,
          lastSyncedAt: new Date().toISOString(),
        });
      },
    }),
    {
      name: "sync-cache",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ lastSyncedAt: state.lastSyncedAt }),
    },
  ),
);
