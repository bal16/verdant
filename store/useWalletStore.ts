import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { EventBus } from "@/lib/event-bus";
import { createLogger } from "@/lib/logger";
import {
  type CreateWalletInput,
  createWallet as createWalletService,
  deleteWallet as deleteWalletService,
  getWallets,
  type Wallet,
  updateWallet as updateWalletService,
} from "@/services/wallet.service";

const logger = createLogger("WalletStore");

interface WalletState {
  wallets: Wallet[];
  totalBalance: number;
  isBalanceHidden: boolean;
  editingWallet: Wallet | null;
  error: string | null;
  toggleBalanceHidden: () => void;
  setEditingWallet: (wallet: Wallet | null) => void;
  setError: (error: string | null) => void;
  fetchWallets: () => void;
  createWallet: (data: CreateWalletInput) => void;
  updateWallet: (id: string, data: Partial<CreateWalletInput>) => void;
  deleteWallet: (id: string) => void;
}

export const useWalletStore = create<WalletState>()(
  persist(
    (set, get) => ({
      wallets: [],
      totalBalance: 0,
      isBalanceHidden: true,
      editingWallet: null,
      error: null,
      toggleBalanceHidden: () => set((state) => ({ isBalanceHidden: !state.isBalanceHidden })),
      setEditingWallet: (wallet) => set({ editingWallet: wallet }),
      setError: (error) => set({ error }),
      fetchWallets: () => {
        try {
          const wallets = getWallets();
          const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);
          set({ wallets, totalBalance, error: null });
        } catch (error) {
          logger.error("Failed to fetch wallets", { err: error, cause: error });
          set({ error: (error as Error).message });
        }
      },
      createWallet: (data) => {
        try {
          const newWallet = createWalletService(data);
          set((state) => ({ wallets: [...state.wallets, newWallet], error: null }));
          get().fetchWallets();
        } catch (error) {
          logger.error("Failed to create wallet", { err: error, cause: error });
          set({ error: (error as Error).message });
        }
      },
      updateWallet: (id, data) => {
        try {
          const updatedWallet = updateWalletService(id, data);
          set((state) => ({
            wallets: state.wallets.map((wallet) => (wallet.id === id ? updatedWallet : wallet)),
            error: null,
          }));
          get().fetchWallets();
        } catch (error) {
          logger.error("Failed to update wallet", { err: error, cause: error });
          set({ error: (error as Error).message });
        }
      },
      deleteWallet: (id) => {
        try {
          deleteWalletService(id);
          set((state) => ({
            wallets: state.wallets.filter((wallet) => wallet.id !== id),
            error: null,
          }));
          get().fetchWallets();
        } catch (error) {
          logger.error("Failed to delete wallet", { err: error, cause: error });
          set({ error: (error as Error).message });
        }
      },
    }),
    {
      // Only the privacy preference persists across launches (initial default
      // stays hidden); wallets and transient editing/error state never do.
      name: "wallet-prefs-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ isBalanceHidden: state.isBalanceHidden }),
    },
  ),
);

EventBus.on("sync:completed", () => useWalletStore.getState().fetchWallets());
