import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseNotification } from "./parser";

/**
 * Synthetic hardening regressions (separate from the frozen v1.0 corpus).
 * These cover success wording that previously collided with overly broad
 * negative guards (peringatan, langganan/subscription, tagihan, top up,
 * saldo anda, approve). All strings are fabricated synthetic examples.
 */
const POST_TIME = 1_760_000_000_000;

describe("parser hardening synthetic regressions", () => {
  it("accepts a successful payment containing a generic 'Peringatan' prefix", () => {
    const result = parseNotification(
      "id.spike.bankalpha",
      "Bank Alpha",
      "Peringatan: pembayaran Rp25.000 di Kopi Sintetis berhasil.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "expense");
    assert.equal(result.amount, 25_000);
    assert.equal(result.merchant, "Kopi Sintetis");
  });

  it("accepts a successful subscription payment", () => {
    const result = parseNotification(
      "id.spike.ewalletgamma",
      "E-Wallet Gamma",
      "Pembayaran langganan Rp55.000 di AwanCampur berhasil.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "expense");
    assert.equal(result.amount, 55_000);
    assert.equal(result.merchant, "AwanCampur");
  });

  it("accepts an English subscription payment", () => {
    const result = parseNotification(
      "id.spike.bankbeta",
      "Beta Bank",
      "Payment of IDR 79,000.00 at AwanCampur for subscription completed.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "expense");
    assert.equal(result.amount, 79_000);
    assert.equal(result.merchant, "AwanCampur");
  });

  it("accepts a successful bill payment containing 'tagihan'", () => {
    const result = parseNotification(
      "id.spike.bankalpha",
      "Bank Alpha",
      "Pembayaran tagihan listrik Rp250.000 di PLN berhasil.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "expense");
    assert.equal(result.amount, 250_000);
    assert.equal(result.merchant, "PLN");
  });

  it("accepts a successful top up as an expense", () => {
    const result = parseNotification(
      "id.spike.ewalletdelta",
      "E-Wallet Delta",
      "Top up Rp100.000 di Dompet Gamma berhasil.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "expense");
    assert.equal(result.amount, 100_000);
    assert.equal(result.merchant, "Dompet Gamma");
  });

  it("still rejects genuine bill and balance reminders", () => {
    const bill = parseNotification(
      "id.spike.ewalletgamma",
      "E-Wallet Gamma",
      "Pengingat tagihan langganan AwanCampur Rp89.000 jatuh tempo pada 20/12/2026.",
      POST_TIME,
    );
    assert.equal(bill.ok, false);
    if (!bill.ok) assert.equal(bill.reason, "bill_reminder");

    const balance = parseNotification(
      "id.spike.bankbeta",
      "Beta Bank",
      "Low balance alert: balance IDR 42,500.00. Top up to avoid disruptions.",
      POST_TIME,
    );
    assert.equal(balance.ok, false);
    if (!balance.ok) assert.equal(balance.reason, "balance_reminder");
  });

  it("still rejects money requests, security alerts, and promos", () => {
    const request = parseNotification(
      "id.spike.bankbeta",
      "Beta Bank",
      "Payment request: Kedai Kopi Luma asks for IDR 45,000.00. Approve to pay.",
      POST_TIME,
    );
    assert.equal(request.ok, false);
    if (!request.ok) assert.equal(request.reason, "request_money");

    const security = parseNotification(
      "id.spike.bankalpha",
      "Bank Alpha",
      "Peringatan keamanan: login baru pada akun Bank Alpha. Bukan Anda?",
      POST_TIME,
    );
    assert.equal(security.ok, false);
    if (!security.ok) assert.equal(security.reason, "login_security");

    const promo = parseNotification(
      "id.spike.ewalletgamma",
      "E-Wallet Gamma",
      "Selamat! voucher diskon Rp15.000 di Kedai Kopi Luma.",
      POST_TIME,
    );
    assert.equal(promo.ok, false);
    if (!promo.ok) assert.equal(promo.reason, "promo");
  });
});
