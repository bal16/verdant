package expo.modules.verdantnotificationlistener

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Offline JVM parity checks for the Kotlin notification parser against a
 * representative slice of the frozen synthetic corpus v1.0 plus hardening cases.
 * Do not add real bank/user notification data here.
 */
class NotificationParserTest {
  private val postTime = 1_760_000_000_000L

  @Test
  fun matchesRepresentativeFrozenCorpusCases() {
    assertAccepted(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Pembayaran Rp25.000 di Kopi Pagi Lab berhasil pada 16/12/2026 08:15. Sisa saldo Rp1.450.000,00.",
      type = "expense",
      amount = 25000L,
      merchant = "Kopi Pagi Lab",
    )
    assertAccepted(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Transfer Rp1.250.000 ke Toko Roti Bulan berhasil. Biaya admin Rp2.500,00. Saldo Rp8.750.000,00.",
      type = "expense",
      amount = 1250000L,
      merchant = "Toko Roti Bulan",
    )
    assertAccepted(
      pkg = "id.spike.bankbeta",
      title = "Beta Bank",
      text = "Payment of IDR 75,000.00 at Kafe Lantai Tiga was successful on 16 Dec 2026 08:20. Available balance IDR 2,400,000.00.",
      type = "expense",
      amount = 75000L,
      merchant = "Kafe Lantai Tiga",
    )
    assertAccepted(
      pkg = "id.spike.bankbeta",
      title = "Beta Bank",
      text = "Transfer IDR 1,250,000 to Studio Foto Lensa completed. Admin fee IDR 2,500.00. Balance IDR 3,747,500.00.",
      type = "expense",
      amount = 1250000L,
      merchant = "Studio Foto Lensa",
    )
    assertAccepted(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Bayar Rp25.000 di Kopi Pagi Lab berhasil. Saldo Rp475.000.",
      type = "expense",
      amount = 25000L,
      merchant = "Kopi Pagi Lab",
    )
    assertAccepted(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Terima Rp150.000 dari Kedai Roti Angin. Saldo Rp625.000.",
      type = "income",
      amount = 150000L,
      merchant = "Kedai Roti Angin",
    )
    assertAccepted(
      pkg = "id.spike.ewalletdelta",
      title = "Delta Pay",
      text = "QRIS Rp25.000 di Kopi Pagi Lab berhasil. Saldo Rp1.025.000.",
      type = "expense",
      amount = 25000L,
      merchant = "Kopi Pagi Lab",
    )
    assertAccepted(
      pkg = "id.spike.ewalletdelta",
      title = "Delta Pay",
      text = "Transfer masuk Rp 300.000,00 dari Toko Roti Bulan. Saldo Rp1.325.000,00.",
      type = "income",
      amount = 300000L,
      merchant = "Toko Roti Bulan",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Kode OTP Anda: 482913. Jangan bagikan kode ini kepada siapa pun.",
      reason = "otp",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Peringatan: login baru pada akun Bank Alpha dari perangkat Android. Bukan Anda? Hubungi kami.",
      reason = "login_security",
    )
    assertRejected(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Promo akhir pekan: cashback Rp15.000 untuk transaksi pertama di Kedai Kopi Luma!",
      reason = "promo",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Pembayaran Rp35.000 di Kedai Roti Angin GAGAL. Saldo tetap Rp2.100.000,00.",
      reason = "failed",
    )
    assertRejected(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Transfer Rp500.000 ke Koperasi Tani Sela sedang diproses. Status: menunggu konfirmasi.",
      reason = "pending",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Saldo Bank Alpha Anda saat ini Rp1.750.000,00. Jaga saldo minimal Rp50.000.",
      reason = "balance_reminder",
    )
    assertRejected(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Pengingat tagihan Langganan AwanCampur Rp89.000 jatuh tempo pada 20/12/2026. Aktifkan autodebit.",
      reason = "bill_reminder",
    )
    assertRejected(
      pkg = "id.spike.ewalletdelta",
      title = "Delta Pay",
      text = "Permintaan uang Rp60.000 dari Toko Sabun Laut menunggu persetujuan Anda.",
      reason = "request_money",
    )
    assertRejected(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Ringkasan 3 transaksi hari ini: total pengeluaran Rp185.000,00. Buka aplikasi untuk detail.",
      reason = "summary_or_group",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Pembayaran QRIS di Kedai Kopi Luma berhasil. Terima kasih telah bertransaksi.",
      reason = "missing_amount",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Pembayaran Rp25.000,50 di Kedai Roti Angin berhasil. Saldo Rp1.000.000,00.",
      reason = "ambiguous_amount",
    )
    assertRejected(
      pkg = "id.spike.bankalpha",
      title = "Bank Alpha",
      text = "Transaksi Rp50.000 dengan Toko Roti Bulan berhasil pada 16/12/2026 10:40.",
      reason = "missing_direction",
    )
    assertRejected(
      pkg = "id.spike.ewalletgamma",
      title = "Gamma Wallet",
      text = "Pembayaran Rp45.000 berhasil pada 16/12/2026 11:20. Saldo Rp1.200.000,00.",
      reason = "missing_merchant",
    )
    assertRejected(
      pkg = "id.spike.ewalletdelta",
      title = "Delta Pay",
      text = "TRX|DEBIT|17500|16/12|REF9912|OK",
      reason = "unsupported_format",
    )
  }

  @Test
  fun matchesHardeningRegressions() {
    assertAccepted("id.spike.bankalpha", "Bank Alpha", "Peringatan: pembayaran Rp25.000 di Kopi Sintetis berhasil.", "expense", 25_000L, "Kopi Sintetis")
    assertAccepted("id.spike.ewalletgamma", "E-Wallet Gamma", "Pembayaran langganan Rp55.000 di AwanCampur berhasil.", "expense", 55_000L, "AwanCampur")
    assertAccepted("id.spike.bankalpha", "Bank Alpha", "Pembayaran tagihan listrik Rp250.000 di PLN berhasil.", "expense", 250_000L, "PLN")
    assertAccepted("id.spike.ewalletdelta", "E-Wallet Delta", "Top up Rp100.000 di Dompet Gamma berhasil.", "expense", 100_000L, "Dompet Gamma")
    assertRejected("id.spike.ewalletgamma", "E-Wallet Gamma", "Pengingat tagihan langganan AwanCampur Rp89.000 jatuh tempo pada 20/12/2026.", "bill_reminder")
    assertRejected("id.spike.bankbeta", "Beta Bank", "Low balance alert: balance IDR 42,500.00. Top up to avoid disruptions.", "balance_reminder")
    assertRejected("id.spike.bankbeta", "Beta Bank", "Payment request: Kedai Kopi Luma asks for IDR 45,000.00. Approve to pay.", "request_money")
  }

  private fun assertAccepted(pkg: String, title: String, text: String, type: String, amount: Long, merchant: String) {
    val result = NotificationParser.parse(pkg, title, text, postTime)
    assertTrue("expected draft for: $title | $text (got $result)", result is ParseResult.Ok)
    val ok = result as ParseResult.Ok
    assertEquals(type, ok.value.type)
    assertEquals(amount, ok.value.amount)
    assertEquals(merchant, ok.value.merchant)
    assertEquals(postTime, ok.value.transactionDate)
  }

  private fun assertRejected(pkg: String, title: String, text: String, reason: String) {
    val result = NotificationParser.parse(pkg, title, text, postTime)
    assertFalse("expected reject $reason for: $title | $text (got $result)", result is ParseResult.Ok)
    assertEquals(reason, (result as ParseResult.Reject).reason)
  }
}
