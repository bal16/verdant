import {
  createWallet as createWalletService,
  getWallets,
  updateWallet as updateWalletService,
  type CreateWalletInput,
  type IWallet,
} from "@/services/wallet.service";
import { create } from "zustand";

interface WalletState {
  wallets: IWallet[];
  totalBalance: number;
  isBalanceHidden: boolean;
  toggleBalanceHidden: () => void;
  fetchWallets: () => void;
  createWallet: (data: CreateWalletInput) => void;
  updateWallet: (id: string, data: Partial<CreateWalletInput>) => void;
}

export const useWalletStore = create<WalletState>((set) => ({
  wallets: [],
  totalBalance: 0,
  isBalanceHidden: false,
  toggleBalanceHidden: () => set((state) => ({ isBalanceHidden: !state.isBalanceHidden })),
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
}));
