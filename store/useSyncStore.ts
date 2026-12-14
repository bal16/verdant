import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createLogger } from "@/lib/logger";

const logger = createLogger("SyncStore");

interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  triggerMockSync: () => Promise<void>;
  setError: (error: string | null) => void;
}

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      isSyncing: false,
      lastSyncedAt: null,
      error: null,
      setError: (error) => set({ error }),

      triggerMockSync: async () => {
        try {
          set({ isSyncing: true, error: null });
          await new Promise((resolve) => setTimeout(resolve, 1500));

          set({
            isSyncing: false,
            lastSyncedAt: new Date().toISOString(),
          });
        } catch (error) {
          logger.error("Failed to trigger mock sync", { err: error, cause: error });
          set({ isSyncing: false, error: (error as Error).message });
        }
      },
    }),
    {
      name: "sync-cache",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ lastSyncedAt: state.lastSyncedAt }),
    },
  ),
);
