import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createWalletMapping,
  resolveFormDefaults,
  resolveWalletSuggestion,
  SPIKE_WALLET_MAPPINGS,
  type WalletMappingEntry,
} from "./wallet-mapping";

const EXPECTED_SYNTHETIC: readonly WalletMappingEntry[] = [
  { pkg: "id.spike.bankalpha", walletLabel: "Bank Alpha", walletType: "bank" },
  { pkg: "id.spike.bankbeta", walletLabel: "Bank Beta", walletType: "bank" },
  { pkg: "id.spike.ewalletgamma", walletLabel: "E-Wallet Gamma", walletType: "e-wallet" },
  { pkg: "id.spike.ewalletdelta", walletLabel: "E-Wallet Delta", walletType: "e-wallet" },
];

describe("SPIKE_WALLET_MAPPINGS fixture", () => {
  it("resolves all four synthetic corpus packages", () => {
    assert.equal(SPIKE_WALLET_MAPPINGS.size, 4);
    for (const entry of EXPECTED_SYNTHETIC) {
      assert.deepEqual(resolveWalletSuggestion(entry.pkg), {
        walletLabel: entry.walletLabel,
        walletType: entry.walletType,
      });
    }
  });

  it("contains only synthetic id.spike.* packages", () => {
    assert.equal(SPIKE_WALLET_MAPPINGS.packages.length, 4);
    for (const pkg of SPIKE_WALLET_MAPPINGS.packages) {
      assert.equal(pkg.startsWith("id.spike."), true, `unexpected package in fixture: ${pkg}`);
    }
  });

  it("cannot be mutated to change resolution", () => {
    assert.equal(Object.isFrozen(SPIKE_WALLET_MAPPINGS), true);
    assert.equal(Object.isFrozen(SPIKE_WALLET_MAPPINGS.packages), true);
    const suggestion = SPIKE_WALLET_MAPPINGS.get("id.spike.bankalpha");
    assert.ok(suggestion !== null);
    suggestion.walletLabel = "MUTATED";
    assert.equal(resolveWalletSuggestion("id.spike.bankalpha")?.walletLabel, "Bank Alpha");
    assert.notEqual(
      resolveWalletSuggestion("id.spike.bankalpha"),
      resolveWalletSuggestion("id.spike.bankalpha"),
      "each lookup returns a fresh copy",
    );
    assert.equal(resolveWalletSuggestion("id.spike.bankalpha") === suggestion, false);
  });
});

describe("resolveWalletSuggestion", () => {
  it("returns null for unmapped and empty packages", () => {
    assert.equal(resolveWalletSuggestion("com.example.other"), null);
    assert.equal(resolveWalletSuggestion(""), null);
    assert.equal(resolveWalletSuggestion("   "), null);
  });

  it("normalizes surrounding whitespace and case", () => {
    assert.deepEqual(resolveWalletSuggestion("  ID.SPIKE.BANKALPHA  "), {
      walletLabel: "Bank Alpha",
      walletType: "bank",
    });
    assert.deepEqual(resolveWalletSuggestion("\tId.Spike.EWalletDelta\n"), {
      walletLabel: "E-Wallet Delta",
      walletType: "e-wallet",
    });
  });

  it("returns only walletLabel and walletType keys", () => {
    const suggestion = resolveWalletSuggestion("id.spike.bankbeta");
    assert.ok(suggestion !== null);
    assert.deepEqual(Object.keys(suggestion).sort(), ["walletLabel", "walletType"]);
  });

  it("supports a custom mapping", () => {
    const custom = createWalletMapping([
      { pkg: "  id.spike.custom  ", walletLabel: "  Custom Wallet  ", walletType: "e-wallet" },
    ]);
    assert.deepEqual(resolveWalletSuggestion("ID.SPIKE.CUSTOM", custom), {
      walletLabel: "Custom Wallet",
      walletType: "e-wallet",
    });
    assert.equal(resolveWalletSuggestion("id.spike.bankalpha", custom), null);
    assert.equal(custom.size, 1);
  });
});

describe("resolveFormDefaults", () => {
  it("leaves wallet blank for unmapped packages and always leaves category blank", () => {
    assert.deepEqual(resolveFormDefaults("com.example.other"), {
      wallet: null,
      category: null,
    });
  });

  it("suggests a wallet with category null for mapped packages", () => {
    const defaults = resolveFormDefaults("id.spike.ewalletgamma");
    assert.deepEqual(Object.keys(defaults).sort(), ["category", "wallet"]);
    assert.equal(defaults.category, null);
    assert.deepEqual(defaults.wallet, {
      walletLabel: "E-Wallet Gamma",
      walletType: "e-wallet",
    });
  });

  it("uses only wallet/category and walletLabel/walletType keys", () => {
    const defaults = resolveFormDefaults("id.spike.bankalpha");
    assert.deepEqual(Object.keys(defaults).sort(), ["category", "wallet"]);
    assert.ok(defaults.wallet !== null);
    assert.deepEqual(Object.keys(defaults.wallet).sort(), ["walletLabel", "walletType"]);
  });
});

describe("createWalletMapping validation", () => {
  it("allows an empty mapping", () => {
    const empty = createWalletMapping([]);
    assert.equal(empty.size, 0);
    assert.deepEqual(empty.packages, []);
    assert.equal(empty.get("id.spike.bankalpha"), null);
  });

  it("rejects blank package or label entries", () => {
    assert.throws(
      () => createWalletMapping([{ pkg: "  ", walletLabel: "A", walletType: "bank" }]),
      /pkg must be a non-empty string/,
    );
    assert.throws(
      () => createWalletMapping([{ pkg: "id.spike.a", walletLabel: "  ", walletType: "bank" }]),
      /walletLabel must be a non-empty string/,
    );
  });

  it("rejects invalid wallet types", () => {
    assert.throws(
      () =>
        createWalletMapping([
          { pkg: "id.spike.a", walletLabel: "A", walletType: "cash" as "bank" },
        ]),
      /invalid walletType/,
    );
  });

  it("rejects duplicate packages after case/whitespace normalization", () => {
    assert.throws(
      () =>
        createWalletMapping([
          { pkg: " id.spike.bankalpha ", walletLabel: "A", walletType: "bank" },
          { pkg: "ID.SPIKE.BANKALPHA", walletLabel: "B", walletType: "e-wallet" },
        ]),
      /duplicate wallet mapping package/,
    );
  });
});
