import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findPossibleDuplicateTransactions,
  isWithinOneLocalDay,
  normalizeMerchant,
} from "./notification-duplicate";

describe("normalizeMerchant", () => {
  it("trims, lowercases, and collapses whitespace", () => {
    assert.equal(normalizeMerchant("  Kopi   Sintetis  "), "kopi sintetis");
    assert.equal(normalizeMerchant(null), "");
    assert.equal(normalizeMerchant(undefined), "");
  });
});

describe("isWithinOneLocalDay", () => {
  it("accepts same local day and adjacent calendar day", () => {
    const a = new Date(2026, 11, 31, 23, 50, 0);
    const b = new Date(2026, 11, 31, 0, 10, 0);
    const c = new Date(2027, 0, 1, 0, 5, 0);
    const d = new Date(2026, 11, 29, 12, 0, 0);
    assert.equal(isWithinOneLocalDay(a, b), true);
    assert.equal(isWithinOneLocalDay(a, c), true);
    assert.equal(isWithinOneLocalDay(b, d), false);
  });
});

describe("findPossibleDuplicateTransactions", () => {
  const candidate = {
    type: "expense" as const,
    amount: 25000,
    merchant: "Kopi Sintetis",
    transactionDate: new Date(2026, 11, 31, 10, 0, 0),
  };

  it("matches same type/amount/normalized merchant on same local day", () => {
    const matches = findPossibleDuplicateTransactions(candidate, [
      {
        id: "tx-1",
        type: "expense",
        amount: 25000,
        notes: " kopi   sintetis ",
        transactionDate: new Date(2026, 11, 31, 21, 0, 0),
      },
    ]);
    assert.deepEqual(matches, [
      { id: "tx-1", reason: "same_day_same_type_amount_merchant", dayDistance: 0 },
    ]);
  });

  it("matches within +/-1 calendar day", () => {
    const matches = findPossibleDuplicateTransactions(candidate, [
      {
        id: "tx-prev",
        type: "expense",
        amount: 25000,
        notes: "Kopi Sintetis",
        transactionDate: new Date(2026, 11, 30, 23, 59, 0),
      },
      {
        id: "tx-next",
        type: "expense",
        amount: 25000,
        notes: "Kopi Sintetis",
        transactionDate: new Date(2027, 0, 1, 0, 1, 0),
      },
    ]);
    assert.equal(matches.length, 2);
    assert.deepEqual(matches.map((m) => m.id).sort(), ["tx-next", "tx-prev"]);
    assert.ok(matches.every((m) => m.dayDistance === 1));
  });

  it("does not match different amount/type/merchant or far date", () => {
    const matches = findPossibleDuplicateTransactions(candidate, [
      {
        id: "amount",
        type: "expense",
        amount: 25001,
        notes: "Kopi Sintetis",
        transactionDate: candidate.transactionDate,
      },
      {
        id: "type",
        type: "income",
        amount: 25000,
        notes: "Kopi Sintetis",
        transactionDate: candidate.transactionDate,
      },
      {
        id: "merchant",
        type: "expense",
        amount: 25000,
        notes: "Warung Sintetis",
        transactionDate: candidate.transactionDate,
      },
      {
        id: "far",
        type: "expense",
        amount: 25000,
        notes: "Kopi Sintetis",
        transactionDate: new Date(2026, 11, 29, 10, 0, 0),
      },
    ]);
    assert.deepEqual(matches, []);
  });

  it("ignores empty merchant candidate", () => {
    const matches = findPossibleDuplicateTransactions({ ...candidate, merchant: "   " }, [
      {
        id: "tx-1",
        type: "expense",
        amount: 25000,
        notes: "Kopi Sintetis",
        transactionDate: candidate.transactionDate,
      },
    ]);
    assert.deepEqual(matches, []);
  });
});
