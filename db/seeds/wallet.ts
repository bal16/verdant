import type { IoniconsIconName } from "@react-native-vector-icons/ionicons";
import { count } from "drizzle-orm";
import type { ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { createLogger } from "@/lib/logger";
import type { Wallet } from "@/services/wallet.service";
import { Wallets } from "@/db/schema";

const logger = createLogger("SeedWallet");

type WalletSeed = Pick<Wallet, "id" | "name" | "type" | "balance"> & {
  icon: IoniconsIconName;
};

export const defaultWallets: WalletSeed[] = [
  {
    id: "cash",
    name: "Uang Tunai",
    type: "cash",
    icon: "wallet-outline",
    balance: 1_000_000,
  },
  {
    id: "bank",
    name: "Rekening Bank",
    type: "bank",
    icon: "receipt-outline",
    balance: 1_000_000,
  },
  {
    id: "e-wallet",
    name: "E-Wallet",
    type: "e-wallet",
    icon: "wallet-outline",
    balance: 1_000_000,
  },
];

export const seedWallets = async (db: ExpoSQLiteDatabase) => {
  const walletCheck = db.select({ value: count() }).from(Wallets).all();
  const hasWallets = walletCheck[0]?.value > 0;

  if (!hasWallets) {
    logger.info("Seeding default wallets...");
    await db.insert(Wallets).values(defaultWallets);
  }
};
