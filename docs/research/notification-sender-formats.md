# Notification Sender Formats — ShopeePay, Shopee, Tokopedia, BRImo, Bank Jago, Flip

> **Date:** 2026-12-31. **Method:** public web research only (official help/news pages, a commercial notification-parser app's documented examples, and public screenshots). **No real user notifications were read or collected** (the attached phone has these apps installed, but no notification content, account data, or transactions were accessed). Amounts/names below are demo/public example values, generalized into templates. Confidence is marked per claim: **verbatim** (quoted from a public source), **illustrative** (third-party example, likely paraphrased/normalized), or **inferred** (pattern reasoned from official descriptions).

## Summary table

| App | Transaction notification channels | Outgoing (money out) example | Incoming (money in) example | Merchant in text? | Confidence |
|---|---|---|---|---|---|
| ShopeePay | Push (Shopee app), merchant app push, email | `Pembayaran Rp45.000 ke WARUNG BU SRI berhasil` (buyer illustrative); seller-side: `Kami telah mentransfer dana untuk pesanan ****` (no amount) | Top-up: `Isi Saldo Berhasil` — `Pengisian saldo sebesar Rp<amount> telah ditambahkan ke ShopeePay-mu. Saldo saat ini sebesar Rp<balance>.` (user-provided, generalized) | Buyer payments: yes (uppercase merchant); seller transfer: order code only; top-up: wallet name only | Illustrative (Moni) + official help + user-provided screenshots (redacted/generalized) |
| Shopee (buyer) | Push in-app notifications tab | `Pembayaran pesanan Rp128.500 berhasil` | Seller side different (order paid / earnings release); not verbatim | No (order only) | Illustrative (Moni) + official help |
| Tokopedia (buyer) | Push, email, SMS (configurable channels) | `Pembayaran pesanan Rp128.500 berhasil`; email: `Pesananmu Rp128.500 sudah dibayar` | Seller: payment completion → earnings balance after settlement period; push copy not found verbatim | No (order only) | Illustrative (Moni) + official help |
| BRImo | Push popup in app; **WhatsApp/SMS real-time** transaction notifications | `Sobat BRI! Dana Rp1.500 keluar dari rekening ****… pada [datetime] KET.…(2SMS) [period]` (user-provided push screenshot, redacted) | `Sobat BRI! Dana Rp10.130 masuk ke rekening ****… pada [datetime] KET.:NBMB` (user-provided push screenshot, redacted) | No merchant; account + datetime + KET reference | Verbatim push pattern (user-provided, redacted) + WA screenshots |
| Bank Jago | Push in app; **email** notification to Maker per transaction | Push wording hint only (“notifikasi uang berhasil dikirim”); verbatim outgoing not observed | `<SENDER NAME> telah mengirim Rp<amount> ke kamu. Butuh bantuan? Silakan Tanya Jago di 1500 746.` (user-provided push, name generalized) | Incoming: sender name (subject) | User-provided incoming push (generalized) + official KB/email; Moni QRIS example low-confidence |
| Flip | Push + email receipt; in-app status screens | Push (user-provided, generalized): `Transaksi #FT<id> berhasil` / `Transaksi ke <BANK> dengan tujuan <NAME> telah selesai diproses` — **no amount** (except product buys like `(PLN 200.000)`) | Top-up incoming exists (“Transaksi Incoming” in Flip terms); push copy not observed | Destination bank + recipient name/VA code; amount usually absent | Official help (status/email) + user-provided push screenshot (redacted/generalized) |

## Per-app details

### ShopeePay
- Official Shopee help (`[Notifikasi] Bagaimana saya tahu jika pembayaran …`, help.shopee.co.id article 72389): if payment processed successfully, user receives a notification via the Shopee app; checked in the Notifications tab. Merchant-side article (72520): successful ShopeePay transactions notify the Shopee Merchant app and appear at the top of transaction history.
- Moni illustrative example (moni.id/catat-otomatis/shopeepay): notification text `Pembayaran Rp45.000 ke WARUNG BU SRI berhasil` → recorded merchant `Warung Bu Sri`, wallet ShopeePay. Treat wording as Moni-normalized illustration, not a verified verbatim push screenshot.
- Seller-side example (user-provided Shopee push screenshot, 2026-12-31; order code redacted here): title `Transfer Dana`, body `Kami telah mentransfer dana untuk pesanan ****`. This is Shopee releasing escrow funds to the seller for an order — notably the push carries **no amount and no merchant**, only an order code. Amount/earnings must be checked in payout history, so quick-insert must abstain here.
- Top-up example (user-provided ShopeePay push screenshot, 2026-12-31; amounts generalized): title `Isi Saldo Berhasil`, body `Pengisian saldo sebesar Rp<amount> telah ditambahkan ke ShopeePay-mu. Saldo saat ini sebesar Rp<balance>.` The same top-up may post duplicate pushes (two identical notifications were visible), and multiple distinct top-ups can stack/group as separate `Isi Saldo Berhasil` pushes with different amounts (user-provided screenshot) — dedupe must distinguish distinct top-ups by notification/content hash, not collapse by title alone (moot while top-ups abstain, below). Parser behavior today: the trailing balance sentence matches the `balance_reminder` guard, so the parser abstains — safe default, because a top-up into one's own wallet is neither clearly income nor a merchant expense without source-account information. Representing top-ups as drafts (expense vs internal transfer) is a product decision left open; do not parse them as income by accident.
- Parser fit (buyer payments): fits current rules (`pembayaran` + `ke` + merchant). QRIS merchant names often ALL-CAPS in examples. Seller transfer notifications abstain `missing_amount` (correct).

### Shopee (buyer)
- Official help (same article 72389): payment-success notifications are delivered in-app (Notifications tab).
- Moni illustrative example (moni.id/catat-otomatis/shopee): `Pembayaran pesanan Rp128.500 berhasil`; email example `Pesananmu Rp128.500 sudah dibayar`; recorded merchant is generic `Pesanan Shopee`.
- Parser fit: **no merchant** → current parser abstains `missing_merchant` (conservative, correct for quick-insert; a generic “Pesanan Shopee” draft would need a deliberate product decision). Seller-side notifications (order paid → earnings) are a different template family and were not found verbatim.

### Tokopedia (buyer)
- Official help (“Cara Mengatur Notifikasi Tokopedia”): notification channels are configurable (Push Notification, Email, SMS).
- Moni illustrative example (moni.id/catat-otomatis/tokopedia): `Pembayaran pesanan Rp128.500 berhasil`; email `Pesananmu Rp128.500 sudah dibayar`; recorded merchant generic `Pesanan Tokopedia`.
- Seller side (official seller university): funds enter seller balance after the settlement period following buyer confirmation/carrier receipt; exact push copy not found verbatim.
- Parser fit: same as Shopee buyer — amount present, merchant absent → abstain.

### BRImo (BRI)
- Official BRI page “Notifikasi Transaksi BRImo” (bri.co.id promo-detail 1924, accessed 2026-12-31): real-time transaction notifications via **WhatsApp/SMS**; enable per account in BRImo (`Semua Rekeningmu` → account → `Status Notifikasi Transaksi` → WhatsApp/SMS → PIN). Purpose stated: immediately know incoming/outgoing activity and detect unknown transactions.
- Public BRI-NOTIF WhatsApp screenshots (official BRI Threads/X posts) show the template pattern (amounts/dates below are public demo values):
  - Incoming: `Sobat BRI! Dana Rp100.000,00 masuk ke rekening ****… pada 04/07/26 14:26:41.` followed by more lines (balance/notes area was masked in the public screenshot), then standard security footer (`Untuk kemudahan & kenyamanan bertransaksi, download BRImo di App Store/Play Store … Pastikan transaksimu aman, jangan memberikan data pribadi … Username, Password, PIN, Kode OTP, M-Token & CVC/CVV`).
  - Another public popup reads similarly: `Sobat BRI! Dana Rp100.000 masuk ke rekening … pada [datetime] KET.…`.
  - Outgoing (user-provided BRImo push screenshot, 2026-12-31; account/phone redacted here): title `BRImo`, body `Sobat BRI! Dana Rp1.500 keluar dari rekening ****… pada 25/07/2026 06:40:48 KET.…(2SMS) 19/07/2026-20/07/2026`. This confirms the debit wording `Dana Rp… keluar dari rekening …`, `dd/mm/yyyy hh:mm:ss` datetime, and a `KET.<ref>(<n>SMS) <period>` suffix; the small Rp1.500 amount with `(2SMS)` looks like the WA/SMS notification fee itself rather than a merchant purchase.
  - Incoming (user-provided BRImo push screenshot, 2026-12-31; account redacted here): title `BRImo`, body `Sobat BRI! Dana Rp10.130 masuk ke rekening ****… pada 19/07/2023 16:16:19 KET.:NBMB`. Confirms the credit wording `Dana Rp… masuk ke rekening …`, `Rp`+dot-thousands amount without decimals, `dd/mm/yyyy hh:mm:ss` datetime, and a `KET.:<code>` suffix. Public WA screenshots show the same `masuk ke rekening` pattern (sometimes with `,00` decimals and masked accounts).
  - Incoming wording is symmetric (`masuk ke rekening`) per the WA template above.
- Official BRI replies in search results: SMS notification thresholds are minimum Rp50.000 (branch registration) / Rp100.000 (app registration) per transaction.
- In-app push popups also exist with the same template (title `BRImo`, e.g. the user-provided screenshot above for an outgoing debit), so a listener allowlisting BRImo **can** see these push notifications; the WA/SMS delivery is a parallel channel with the same wording.
- Parser fit: push/WA/SMS text has amount + `ke/dari rekening …` + datetime, merchant generally absent (account number, not a counterparty name) → parser abstains `missing_merchant` unless keterangan/notes lines carry a merchant. Fee-like debits (`(nSMS)` suffix, tiny amounts) likewise have no merchant and must not become drafts.

### Bank Jago
- Official KB (`kb.jago.com/article/notifikasi-transaksi`): “Email notifikasi atas setiap transaksi yang berhasil dijalankan akan dikirimkan kepada Maker …” — i.e., per-transaction **email** notifications are documented; push copy not quoted there.
- Jago Transfer & Bayar page snippet: “Kamu akan mendapat notifikasi uang berhasil dikirim” (outgoing hint, paraphrase from marketing copy).
- Moni illustrative example (moni.id/catat-otomatis/bank-jago): `Pembayaran QRIS Rp45.000 ke WARUNG BU SRI berhasil` — same normalized pattern as BRImo/ShopeePay pages, so treat as low-confidence for verbatim Jago wording.
- Incoming push example (user-provided Jago push screenshot, 2026-12-31; sender name generalized here): title `Jago`, body `<SENDER NAME> telah mengirim Rp<amount> ke kamu. Butuh bantuan? Silakan Tanya Jago di 1500 746.` Amount uses dot-thousands (`Rp15.717` in the screenshot); `1500 746` is Jago's public contact number. Outgoing Jago push wording remains unobserved.
- Parser fit: incoming sender-subject pattern now parses (income marker `ke kamu` + sender-subject merchant fallback, TS + Kotlin parity; synthetic regression test locks it). QRIS/payment notifications (if push exists with that phrasing) fit current rules; email receipts would be a separate channel outside the in-app listener model.

### Flip
- Official Flip Help (article 7382, “Apa arti status transaksi”): status `Berhasil` means the sent money reached the destination account; on success the user receives an email transfer receipt. Refund guide (25706): user gets a notification once refund succeeds and can view the receipt in-app.
- In-app receipt screens in public help screenshots read `Transaksi Berhasil`, `Transaction Successfully Processed`, `Transaksi berhasil diproses` with amount, destination bank/account, and fees — these are **in-app/email receipts**, not push copy.
- Outgoing push example (user-provided Flip push screenshot, 2026-12-31; recipient names and transaction IDs generalized/redacted here): title `Transaksi #FT<digits> berhasil`, body `Transaksi ke <BANK> dengan tujuan <RECIPIENT NAME> telah selesai diproses`. Variants observed in the same stack: `Transaksi ke BRI dengan tujuan BRIVA <code> …` (virtual-account destination) and a bill/product purchase `Transaksi #DPP<digits> berhasil` / `Transaksi Listrik Prabayar (PLN 200.000) sudah selesai diproses`. Critically, the bank-transfer pushes carry **no amount** (only the PLN product example embeds an amount, without a currency token). Many such pushes can stack with different transaction IDs.
- Flip transfers to its pooling accounts historically generate bank SMS such as `Transfer Berhasil … Ke FLIP TECH LENTERA Rp…` (visible in a help.flip.id screenshot) — that is the **originating bank’s** SMS, not a Flip push.
- Moni has no Flip page (404 at moni.id/catat-otomatis/flip). Incoming Flip-to-Flip/top-up push copy remains **unknown** (not observed).
- Parser fit: Flip outgoing pushes currently abstain `missing_amount` (no `Rp/IDR` amount token), which is the safe outcome — amount/destination-bank-only drafts would be wrong. Viable Flip quick-insert would need the amount from email/in-app receipts, a different channel than push. Do not allowlist Flip for amount extraction from push text alone.

## Parser implications

- **Marketplace buyer notifications (Shopee/Tokopedia)** typically carry amount + order wording but **no merchant** → quick-insert must abstain or use a deliberate generic merchant (“Pesanan Shopee/Tokopedia”); do not silently invent a merchant.
- **BRImo push/WA/SMS** carries account + amount + datetime (no merchant; small `(nSMS)` fee debits included) → abstain unless notes contain a counterparty. The same template arrives as a BRImo app push, so BRImo allowlisting would surface these; WhatsApp delivery itself stays out of scope.
- **ShopeePay/QRIS payments** are the best fit for the current parser (amount + `ke/di` + merchant, often ALL-CAPS). Seller-side “Transfer Dana” pushes (order code only, no amount) correctly abstain `missing_amount`.
- **Marketplace seller payouts (Shopee/Tokopedia/Flip/Jago)** are earnings releases, not purchases: amount is often absent from the push or only in payout history/email. Treat seller notifications as out of scope for quick-insert drafts until payout-specific templates are verified.
- **Flip/Jago push copy** is not verified verbatim; keep them out of the allowlist until real (synthetic/test-account) notification samples are captured with consent, redacted, and added as held-out cases. Do not add real customer notification text to the repo.

## Sources (accessed 2026-12-31)

- Moni illustrative notification pages: https://moni.id/catat-otomatis/shopeepay · /shopee · /tokopedia · /bri · /bank-jago (Flip slug 404)
- Shopee Help: https://help.shopee.co.id article 72389 (payment notification), article 72520 (merchant notification), article 175137 (QRIS merchant)
- Tokopedia Help: “Cara Mengatur Notifikasi Tokopedia” (tokopedia.com/help); Seller Center university settlement-period articles
- BRI official: https://bri.co.id/web/guest/promo-detail/1924 (“Notifikasi Transaksi BRImo”); public BRI-NOTIF WhatsApp screenshots on official Threads/X posts
- Bank Jago KB: https://kb.jago.com/article/notifikasi-transaksi; Jago Transfer & Bayar page (jago.com)
- Flip Help: https://help.flip.id article 7382 (transaction statuses), 25706 (refund notification), 7143/7146 (transfer/mutation checks)

*Research note: general web search from this network was unreliable (search engines returned locale-mismatched results); evidence above was gathered via a headed browser session (Google results + official pages) on 2026-12-31. Verbatim push screenshots for ShopeePay/Shopee/Tokopedia/Jago/Flip were not obtained; their “examples” are third-party illustrations and are labeled as such.*
