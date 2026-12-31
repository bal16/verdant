/**
 * Spike-local package-to-wallet mapping stub (Task 3, non-device).
 *
 * Contains ONLY synthetic corpus packages mapped to synthetic wallet labels.
 * No real bank/e-wallet package names, no DB wallet IDs, no network, no storage,
 * and no UI wiring. A later production implementation would replace this with
 * user-configured wallet mappings; category is intentionally always null here
 * (no keyword guessing in this stub).
 */

export type WalletType = "bank" | "e-wallet";

export type WalletMappingEntry = {
  pkg: string;
  walletLabel: string;
  walletType: WalletType;
};

export type WalletSuggestion = {
  walletLabel: string;
  walletType: WalletType;
};

export type QuickInsertFormDefaults = {
  wallet: WalletSuggestion | null;
  category: null;
};

/** Immutable lookup handle; the internal map is never exposed for mutation. */
export type WalletMapping = {
  readonly size: number;
  readonly packages: readonly string[];
  get(pkg: string): WalletSuggestion | null;
};

const VALID_WALLET_TYPES: ReadonlySet<string> = new Set<WalletType>(["bank", "e-wallet"]);

/** Synthetic corpus fixtures ONLY. */
export const SPIKE_WALLET_MAPPINGS: WalletMapping = createWalletMapping([
  { pkg: "id.spike.bankalpha", walletLabel: "Bank Alpha", walletType: "bank" },
  { pkg: "id.spike.bankbeta", walletLabel: "Bank Beta", walletType: "bank" },
  { pkg: "id.spike.ewalletgamma", walletLabel: "E-Wallet Gamma", walletType: "e-wallet" },
  { pkg: "id.spike.ewalletdelta", walletLabel: "E-Wallet Delta", walletType: "e-wallet" },
]);

function normalizePackage(pkg: string): string {
  return pkg.trim().toLowerCase();
}

/** Build a frozen lookup from validated entries; duplicate packages throw. */
export function createWalletMapping(entries: readonly WalletMappingEntry[]): WalletMapping {
  const byPackage = new Map<string, WalletSuggestion>();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") {
      throw new Error("wallet mapping entry must be an object");
    }
    if (typeof entry.pkg !== "string" || entry.pkg.trim().length === 0) {
      throw new Error("wallet mapping pkg must be a non-empty string");
    }
    if (typeof entry.walletLabel !== "string" || entry.walletLabel.trim().length === 0) {
      throw new Error("wallet mapping walletLabel must be a non-empty string");
    }
    if (!VALID_WALLET_TYPES.has(entry.walletType)) {
      throw new Error(`invalid walletType: ${String(entry.walletType)}`);
    }
    const key = normalizePackage(entry.pkg);
    if (byPackage.has(key)) {
      throw new Error(`duplicate wallet mapping package: ${key}`);
    }
    byPackage.set(key, {
      walletLabel: entry.walletLabel.trim(),
      walletType: entry.walletType,
    });
  }

  const packages = Object.freeze([...byPackage.keys()]);
  return Object.freeze({
    size: byPackage.size,
    packages,
    get(pkg: string): WalletSuggestion | null {
      if (typeof pkg !== "string") return null;
      const key = normalizePackage(pkg);
      if (key.length === 0) return null;
      const found = byPackage.get(key);
      // Return a copy so callers cannot mutate mapping state.
      return found ? { walletLabel: found.walletLabel, walletType: found.walletType } : null;
    },
  });
}

/** Look up a wallet suggestion; unmapped/empty packages return null (blank form). */
export function resolveWalletSuggestion(
  pkg: string,
  mapping: WalletMapping = SPIKE_WALLET_MAPPINGS,
): WalletSuggestion | null {
  return mapping.get(pkg);
}

/** Form defaults: optional wallet suggestion, category always blank (null). */
export function resolveFormDefaults(
  pkg: string,
  mapping: WalletMapping = SPIKE_WALLET_MAPPINGS,
): QuickInsertFormDefaults {
  return {
    wallet: resolveWalletSuggestion(pkg, mapping),
    category: null,
  };
}
