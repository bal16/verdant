import { create } from "zustand";
import {
  type CreateWalletInput,
  createWallet as createWalletService,
  deleteWallet as deleteWalletService,
  getWallets,
  type IWallet,
  updateWallet as updateWalletService,
} from "@/services/wallet.service";
import { EventBus } from "@/lib/event-bus";

interface WalletState {
  wallets: IWallet[];
  totalBalance: number;
  isBalanceHidden: boolean;
  editingWallet: IWallet | null;
  toggleBalanceHidden: () => void;
  setEditingWallet: (wallet: IWallet | null) => void;
  fetchWallets: () => void;
  createWallet: (data: CreateWalletInput) => void;
  updateWallet: (id: string, data: Partial<CreateWalletInput>) => void;
  deleteWallet: (id: string) => void;
}

export const useWalletStore = create<WalletState>((set, get) => ({
  wallets: [],
  totalBalance: 0,
  isBalanceHidden: true,
  editingWallet: null,
  toggleBalanceHidden: () => set((state) => ({ isBalanceHidden: !state.isBalanceHidden })),
  setEditingWallet: (wallet) => set({ editingWallet: wallet }),
  fetchWallets: () => {
    const wallets = getWallets();
    const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);
    set({ wallets, totalBalance });
  },
  createWallet: (data) => {
    const newWallet = createWalletService(data);
    set((state) => ({ wallets: [...state.wallets, newWallet] }));
    get().fetchWallets();
  },
  updateWallet: (id, data) => {
    const updatedWallet = updateWalletService(id, data);
    set((state) => ({
      wallets: state.wallets.map((wallet) => (wallet.id === id ? updatedWallet : wallet)),
    }));
    get().fetchWallets();
  },
  deleteWallet: (id) => {
    deleteWalletService(id);
    set((state) => ({
      wallets: state.wallets.filter((wallet) => wallet.id !== id),
    }));
    get().fetchWallets();
  },
}));

EventBus.on("sync:completed", () => useWalletStore.getState().fetchWallets());
