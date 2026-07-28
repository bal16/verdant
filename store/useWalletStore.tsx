import {
  createWallet as createWalletService,
  getWallets,
  updateWallet as updateWalletService,
  deleteWallet as deleteWalletService,
  type CreateWalletInput,
  type IWallet,
} from "@/services/wallet.service";
import { create } from "zustand";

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

export const useWalletStore = create<WalletState>((set) => ({
  wallets: [],
  totalBalance: 0,
  isBalanceHidden: false,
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
  },
  updateWallet: (id, data) => {
    const updatedWallet = updateWalletService(id, data);
    set((state) => ({
      wallets: state.wallets.map((wallet) =>
        wallet.id === id ? updatedWallet : wallet,
      ),
    }));
  },
  deleteWallet: (id) => {
    deleteWalletService(id);
    set((state) => ({
      wallets: state.wallets.filter((wallet) => wallet.id !== id),
    }));
  },
}));
