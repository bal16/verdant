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

  it("abstains on BRImo account debit/credit notifications without a merchant", () => {
    // Synthetic redacted version of a real BRImo push pattern (account/phone changed).
    const debit = parseNotification(
      "id.co.bri.brimo",
      "BRImo",
      "Sobat BRI! Dana Rp1.500 keluar dari rekening 348500000000001 pada 25/07/2026 06:40:48 KET.628500000000(2SMS) 19/07/2026-20/07/2026",
      POST_TIME,
    );
    assert.equal(debit.ok, false);
    if (!debit.ok) assert.equal(debit.reason, "missing_merchant");

    const credit = parseNotification(
      "id.co.bri.brimo",
      "BRImo",
      "Sobat BRI! Dana Rp25.000 masuk ke rekening 348500000000001 pada 31/12/2026 13:07:14 KET.:200001012_OB_1000000000000001",
      POST_TIME,
    );
    assert.equal(credit.ok, false);
    if (!credit.ok) assert.equal(credit.reason, "missing_merchant");
  });

  it("abstains on a ShopeePay seller transfer notification without an amount", () => {
    // Synthetic redacted version of a seller-side "Transfer Dana" push pattern.
    const result = parseNotification(
      "com.shopee.id",
      "Transfer Dana",
      "Kami telah mentransfer dana untuk pesanan 20081C000AB12",
      POST_TIME,
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "missing_amount");
  });

  it("abstains on a ShopeePay top-up notification with a balance statement", () => {
    // Synthetic version of a top-up success push pattern (amounts changed).
    // Current safe behavior: balance statement guard abstains; representing
    // own-wallet top-ups as drafts is an open product decision.
    const result = parseNotification(
      "com.shopeepay.id",
      "Isi Saldo Berhasil",
      "Pengisian saldo sebesar Rp50.000 telah ditambahkan ke ShopeePay-mu. Saldo saat ini sebesar Rp53.250.",
      POST_TIME,
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "balance_reminder");
  });

  it("abstains on Flip transfer notifications without an amount", () => {
    // Synthetic redacted versions of Flip outgoing push patterns.
    const bankTransfer = parseNotification(
      "id.flip",
      "Transaksi #FT00000001 berhasil",
      "Transaksi ke BCA dengan tujuan PENGGUNA SINTETIS telah selesai diproses",
      POST_TIME,
    );
    assert.equal(bankTransfer.ok, false);
    if (!bankTransfer.ok) assert.equal(bankTransfer.reason, "missing_amount");

    const productBuy = parseNotification(
      "id.flip",
      "Transaksi #DPP00000001 berhasil",
      "Transaksi Listrik Prabayar (PLN 200.000) sudah selesai diproses",
      POST_TIME,
    );
    assert.equal(productBuy.ok, false);
    if (!productBuy.ok) assert.equal(productBuy.reason, "missing_amount");
  });

  it("parses a Jago incoming transfer with the sender as merchant", () => {
    // Synthetic redacted version of a Jago incoming push pattern (name changed).
    const result = parseNotification(
      "com.jago.digitalBanking",
      "Jago",
      "Pengirim Sintetis Uji telah mengirim Rp15.717 ke kamu. Butuh bantuan? Silakan Tanya Jago di 1500 746.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "income");
    assert.equal(result.amount, 15_717);
    assert.equal(result.merchant, "Pengirim Sintetis Uji");
  });

  it("parses a ShopeePay incoming balance notification with the sender as merchant", () => {
    // Synthetic generalized version of a "Saldo ShopeePay Diterima" push pattern.
    const result = parseNotification(
      "com.shopeepay.id",
      "Saldo ShopeePay Diterima",
      "Rp25.000 telah diterima dari Pengirim Sintetis. Klik untuk cek rinciannya.",
      POST_TIME,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.type, "income");
    assert.equal(result.amount, 25_000);
    assert.equal(result.merchant, "Pengirim Sintetis");
  });

  it("abstains on a generic ShopeePay payment that repeats the amount in title and body", () => {
    // Identical title/body amounts are one amount (not ambiguous); no merchant follows.
    const result = parseNotification(
      "com.shopeepay.id",
      "Pembayaran sebesar Rp48.500 berhasil",
      "Pembayaran sebesar Rp48.500 dengan ShopeePay telah berhasil.",
      POST_TIME,
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "missing_merchant");
  });

  it("abstains on Jago internal pocket transfers and withdrawals", () => {
    // Synthetic generalized versions of own-pocket movement pushes.
    const moved = parseNotification(
      "com.jago.digitalBanking",
      "Jago",
      "Rp25.000 telah dipindahkan dari Kantong Kantong Utama ke Kantong Contoh.",
      POST_TIME,
    );
    assert.equal(moved.ok, false);
    if (!moved.ok) assert.equal(moved.reason, "missing_direction");

    const withdrawn = parseNotification(
      "com.jago.digitalBanking",
      "Jago",
      "Kamu menarik Rp25.000 dari Kantong Contoh. Butuh bantuan? Silakan Tanya Jago di 1500 746.",
      POST_TIME,
    );
    assert.equal(withdrawn.ok, false);
    if (!withdrawn.ok) assert.equal(withdrawn.reason, "missing_direction");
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
