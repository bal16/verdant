# Notification Quick-Insert — Frozen Synthetic Corpus (Task 2 Step 1, v1.0)

> Version **1.0**, frozen **2026-12-26** before any parser rules were tuned. Synthetic-only: every sender, package, merchant/counterparty, amount, and message below is fabricated in Indonesian/English bank and e-wallet styles for the spike. No real user, account, transaction, bank, or merchant data is included. Source of truth: `modules/verdant-notification-listener/src/corpus.ts` (shared types in `modules/verdant-notification-listener/src/types.ts`). Do not edit expectations when tuning the parser; add a new versioned corpus instead.

## 1. Shape and conventions

- `postTime` is a fixed epoch-ms literal; the ISO column shows the same instant in `+07:00` (WIB).
- `transactionDate` for a positive case is expected to be derived from `postTime` (same instant, epoch ms); the corpus does not carry a separate transaction timestamp.
- Positive `expected.amount` is a positive whole-IDR integer; `expected.merchant` is the exact counterparty string as it should appear in the form (no `di`/`ke`/`dari`/`at`/`from`/`to` prefix, original capitalization preserved).
- Negative cases are single-reason near-misses: each belongs unambiguously to its `expected.reason` and deliberately avoids blending two reject categories.
- Fictional senders and packages:

| Template family | Package | Sender label |
| --- | --- | --- |
| `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha |
| `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank |
| `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet |
| `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay |

## 2. Counts

Total **80** cases: **44 positive**, **36 negative** (14 reject reasons covered).

### By split and family

| Family | Package | Positive | Negative | Total |
| --- | --- | ---: | ---: | ---: |
| `bankalpha_id_formal` | `id.spike.bankalpha` | 11 | 10 | 21 |
| `bankbeta_en_formal` | `id.spike.bankbeta` | 11 | 13 | 24 |
| `ewalletgamma_id_short` | `id.spike.ewalletgamma` | 11 | 8 | 19 |
| `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | 11 | 5 | 16 |
| **Total** | | **44** | **36** | **80** |

### By reject reason

| Reject reason | Count | Case IDs |
| --- | ---: | --- |
| `otp` | 3 | `N-OTP-01`, `N-OTP-02`, `N-OTP-03` |
| `login_security` | 3 | `N-SEC-01`, `N-SEC-02`, `N-SEC-03` |
| `promo` | 3 | `N-PROMO-01`, `N-PROMO-02`, `N-PROMO-03` |
| `failed` | 3 | `N-FAIL-01`, `N-FAIL-02`, `N-FAIL-03` |
| `pending` | 2 | `N-PEND-01`, `N-PEND-02` |
| `balance_reminder` | 2 | `N-BAL-01`, `N-BAL-02` |
| `bill_reminder` | 2 | `N-BILL-01`, `N-BILL-02` |
| `request_money` | 2 | `N-REQ-01`, `N-REQ-02` |
| `summary_or_group` | 3 | `N-SUM-01`, `N-SUM-02`, `N-SUM-03` |
| `missing_amount` | 3 | `N-NOAMT-01`, `N-NOAMT-02`, `N-NOAMT-03` |
| `ambiguous_amount` | 4 | `N-AMBIG-01`, `N-AMBIG-02`, `N-AMBIG-03`, `N-AMBIG-04` |
| `missing_direction` | 2 | `N-NODIR-01`, `N-NODIR-02` |
| `missing_merchant` | 2 | `N-NOMERCH-01`, `N-NOMERCH-02` |
| `unsupported_format` | 2 | `N-FMT-01`, `N-FMT-02` |

Coverage highlights: 15 English positive cases (`P-B01`–`P-B11`, `P-D03`, `P-D04`, `P-D05`, `P-D10`); amount formats `Rp25.000`, `Rp 25.000,00`, `Rp1.250.000`, `Rp 3.500.000`, `IDR 75,000.00`, `IDR 1,250,000`, `IDR 4,000,000`; fee/admin and balance distractors; merchant in title/body split and after `di`, `ke`, `dari`, `at`, `from`, `to`.

## 3. Positive cases

### bankalpha_id_formal (`id.spike.bankalpha`)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `P-A01` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Pembayaran Rp25.000 di Kopi Pagi Lab berhasil pada 16/12/2026 08:15. Sisa saldo Rp1.450.000,00. | 2026-12-16T08:15:00.000+07:00 / `1797383700000` | draft: `expense`, 25000 IDR, `Kopi Pagi Lab` | Compact Rp dot-thousands; 'di' merchant; balance mention. |
| `P-A02` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Transfer Rp1.250.000 ke Toko Roti Bulan berhasil. Biaya admin Rp2.500,00. Saldo Rp8.750.000,00. | 2026-12-16T08:26:07.000+07:00 / `1797384367000` | draft: `expense`, 1250000 IDR, `Toko Roti Bulan` | Millions amount, 'ke' merchant, admin fee and balance distractors. |
| `P-A03` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Dana masuk Rp3.500.000 dari Koperasi Tani Sela telah diterima. Saldo Rp5.200.000,00. | 2026-12-16T08:37:14.000+07:00 / `1797385034000` | draft: `income`, 3500000 IDR, `Koperasi Tani Sela` | Indonesian credit with 'dari' merchant. |
| `P-A04` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha — Debit | Pembayaran Rp 25.000,00 di Kedai Kopi Luma berhasil. Saldo Rp1.425.000,00. | 2026-12-16T08:48:21.000+07:00 / `1797385701000` | draft: `expense`, 25000 IDR, `Kedai Kopi Luma` | Space after Rp and explicit ,00 zero decimals. |
| `P-A05` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha — Kredit | Transfer masuk Rp 750.000,00 dari Toko Sabun Laut diterima pada 16/12/2026 09:40. Saldo Rp2.175.000,00. | 2026-12-16T09:40:28.000+07:00 / `1797388828000` | draft: `income`, 750000 IDR, `Toko Sabun Laut` | Credit marker in title plus 'dari' in body. |
| `P-A06` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Pembayaran di Warung Tiga Daun | Bank Alpha: transaksi Rp48.000 berhasil pada 16/12/2026 10:05. Saldo Rp900.000,00. | 2026-12-16T10:05:03.000+07:00 / `1797390303000` | draft: `expense`, 48000 IDR, `Warung Tiga Daun` | Merchant only in title; direction and amount in body. |
| `P-A07` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Transfer masuk dari Apotek Cahaya Semi | Bank Alpha: dana Rp 215.000,00 diterima ke rekening Anda. Saldo Rp1.115.000,00. | 2026-12-16T09:21:10.000+07:00 / `1797387670000` | draft: `income`, 215000 IDR, `Apotek Cahaya Semi` | Merchant in title after 'dari'; 'ke rekening Anda' is not a merchant. |
| `P-A08` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Pembayaran QRIS Rp 450.000 di Pasar Segar Melati berhasil. Biaya admin Rp1.000,00. Saldo Rp3.049.000,00. | 2026-12-16T09:32:17.000+07:00 / `1797388337000` | draft: `expense`, 450000 IDR, `Pasar Segar Melati` | QRIS label plus admin fee distractor. |
| `P-A09` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Pembayaran Rp12.500,00 di Laundry Uap Lembut berhasil. Saldo Rp987.500,00. | 2026-12-16T09:43:24.000+07:00 / `1797389004000` | draft: `expense`, 12500 IDR, `Laundry Uap Lembut` | Small amount with zero decimals and balance. |
| `P-A10` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Transfer Rp2.000.000 ke Bengkel Roda Dua berhasil pada 16/12/2026 13:22. Saldo Rp6.000.000,00. | 2026-12-16T13:22:31.000+07:00 / `1797402151000` | draft: `expense`, 2000000 IDR, `Bengkel Roda Dua` | Large transfer out, no fee. |
| `P-A11` | positive | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha — Kredit | Refund Rp 89.000,00 dari Toko Buku Rimba diterima. Saldo Rp1.089.000,00. | 2026-12-16T10:05:06.000+07:00 / `1797390306000` | draft: `income`, 89000 IDR, `Toko Buku Rimba` | Refund wording as credit with 'dari' merchant. |

### bankbeta_en_formal (`id.spike.bankbeta`)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `P-B01` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Payment of IDR 75,000.00 at Kafe Lantai Tiga was successful on 16 Dec 2026 08:20. Available balance IDR 2,400,000.00. | 2026-12-16T08:20:13.000+07:00 / `1797384013000` | draft: `expense`, 75000 IDR, `Kafe Lantai Tiga` | English IDR comma decimals, 'at' merchant. |
| `P-B02` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Transfer IDR 1,250,000 to Studio Foto Lensa completed. Admin fee IDR 2,500.00. Balance IDR 3,747,500.00. | 2026-12-16T10:27:20.000+07:00 / `1797391640000` | draft: `expense`, 1250000 IDR, `Studio Foto Lensa` | English 'to' merchant with admin fee and balance. |
| `P-B03` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Credit of IDR 4,000,000 from Koperasi Tani Sela received. Balance IDR 6,500,000.00. | 2026-12-16T10:38:27.000+07:00 / `1797392307000` | draft: `income`, 4000000 IDR, `Koperasi Tani Sela` | English credit with 'from' merchant, no decimals on amount. |
| `P-B04` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank — Debit Alert | IDR 18,500.00 debited at Toko Roti Bulan on 16 Dec 2026 09:05. Balance IDR 981,500.00. | 2026-12-16T09:05:34.000+07:00 / `1797386734000` | draft: `expense`, 18500 IDR, `Toko Roti Bulan` | Direction via 'debited' in body, 'at' merchant. |
| `P-B05` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank — Credit Alert | IDR 620,000.00 received from Toko Sabun Laut. Reference BX-4410. | 2026-12-16T11:00:09.000+07:00 / `1797393609000` | draft: `income`, 620000 IDR, `Toko Sabun Laut` | Direction via 'received from'. |
| `P-B06` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Payment to Klinik Gigi Bintang | Beta Bank: IDR 350,000.00 processed successfully at 10:15. Available balance IDR 1,650,000.00. | 2026-12-16T10:15:16.000+07:00 / `1797390916000` | draft: `expense`, 350000 IDR, `Klinik Gigi Bintang` | Merchant in title after 'to'; 'at 10:15' in body is a time. |
| `P-B07` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Transfer from Toko Bunga Kertas | Beta Bank: IDR 125,000.00 credited to your account on 16 Dec 2026 11:00. | 2026-12-16T11:00:23.000+07:00 / `1797393623000` | draft: `income`, 125000 IDR, `Toko Bunga Kertas` | Merchant in title after 'from'; 'credited to your account' in body. |
| `P-B08` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Card payment IDR 260,000 at Kedai Kopi Luma succeeded. Fee IDR 0.00. | 2026-12-16T11:33:30.000+07:00 / `1797395610000` | draft: `expense`, 260000 IDR, `Kedai Kopi Luma` | Zero-fee mention must not be picked as amount. |
| `P-B09` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Transfer IDR 900,000.00 to Toko Buku Rimba completed. New balance IDR 5,100,000.00. | 2026-12-16T11:44:37.000+07:00 / `1797396277000` | draft: `expense`, 900000 IDR, `Toko Buku Rimba` | Amount with .00 and larger balance distractor. |
| `P-B10` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Deposit IDR 2,500,000 from Apotek Cahaya Semi credited. Balance IDR 3,200,000.00. | 2026-12-16T11:55:12.000+07:00 / `1797396912000` | draft: `income`, 2500000 IDR, `Apotek Cahaya Semi` | Deposit wording as credit. |
| `P-B11` | positive | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Payment of IDR 42,000 at Warung Tiga Daun successful on 16 Dec 2026 14:35. | 2026-12-16T14:35:19.000+07:00 / `1797406519000` | draft: `expense`, 42000 IDR, `Warung Tiga Daun` | No balance mention; plain IDR thousands. |

### ewalletgamma_id_short (`id.spike.ewalletgamma`)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `P-C01` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Bayar Rp25.000 di Kopi Pagi Lab berhasil. Saldo Rp475.000. | 2026-12-16T12:17:26.000+07:00 / `1797398246000` | draft: `expense`, 25000 IDR, `Kopi Pagi Lab` | Short colloquial 'Bayar ... di'. |
| `P-C02` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Terima Rp150.000 dari Kedai Roti Angin. Saldo Rp625.000. | 2026-12-16T12:28:33.000+07:00 / `1797398913000` | draft: `income`, 150000 IDR, `Kedai Roti Angin` | Short 'Terima ... dari'. |
| `P-C03` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Kirim Rp 75.000,00 ke Toko Buku Rimba berhasil. Biaya Rp1.000,00. Saldo Rp549.000,00. | 2026-12-16T12:39:40.000+07:00 / `1797399580000` | draft: `expense`, 75000 IDR, `Toko Buku Rimba` | Short 'Kirim ... ke' with fee. |
| `P-C04` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Bayar di Laundry Uap Lembut | Gamma Wallet: Rp32.000 berhasil. Saldo Rp217.000. | 2026-12-16T12:50:15.000+07:00 / `1797400215000` | draft: `expense`, 32000 IDR, `Laundry Uap Lembut` | Merchant in title only, amount in body. |
| `P-C05` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Terima dari Pasar Segar Melati | Gamma Wallet: Rp 210.000,00 masuk ke saldo. Total Rp910.000,00. | 2026-12-16T13:01:22.000+07:00 / `1797400882000` | draft: `income`, 210000 IDR, `Pasar Segar Melati` | Income direction in title; 'masuk ke saldo' is not a merchant. |
| `P-C06` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Bayar Rp9.500 di Toko Sabun Laut berhasil. Saldo Rp240.500. | 2026-12-16T13:12:29.000+07:00 / `1797401549000` | draft: `expense`, 9500 IDR, `Toko Sabun Laut` | Under-10k compact Rp amount. |
| `P-C07` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Masuk Rp1.250.000 dari Koperasi Tani Sela. Saldo Rp1.490.000. | 2026-12-16T13:23:36.000+07:00 / `1797402216000` | draft: `income`, 1250000 IDR, `Koperasi Tani Sela` | 'Masuk ... dari' credit. |
| `P-C08` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Bayar Rp 500.000,00 di Bengkel Roda Dua berhasil. Saldo Rp990.000,00. | 2026-12-16T13:34:43.000+07:00 / `1797402883000` | draft: `expense`, 500000 IDR, `Bengkel Roda Dua` | Zero-decimal Rp with space. |
| `P-C09` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Kirim Rp 60.000,00 ke Kafe Lantai Tiga berhasil pada 16/12/2026 15:10. | 2026-12-16T15:10:18.000+07:00 / `1797408618000` | draft: `expense`, 60000 IDR, `Kafe Lantai Tiga` | No balance line; timestamp only. |
| `P-C10` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Refund Rp45.000 dari Studio Foto Lensa diterima. Saldo Rp345.000. | 2026-12-16T13:56:25.000+07:00 / `1797404185000` | draft: `income`, 45000 IDR, `Studio Foto Lensa` | Short refund credit. |
| `P-C11` | positive | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Bayar Rp 18.000,00 di Apotek Cahaya Semi berhasil. Biaya admin Rp500,00. Saldo Rp326.500,00. | 2026-12-16T14:07:32.000+07:00 / `1797404852000` | draft: `expense`, 18000 IDR, `Apotek Cahaya Semi` | Admin fee distractor in short style. |

### ewalletdelta_qris_transfer (`id.spike.ewalletdelta`)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `P-D01` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | QRIS Rp25.000 di Kopi Pagi Lab berhasil. Saldo Rp1.025.000. | 2026-12-16T14:18:39.000+07:00 / `1797405519000` | draft: `expense`, 25000 IDR, `Kopi Pagi Lab` | Indonesian QRIS debit. |
| `P-D02` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Transfer masuk Rp 300.000,00 dari Toko Roti Bulan. Saldo Rp1.325.000,00. | 2026-12-16T14:29:46.000+07:00 / `1797406186000` | draft: `income`, 300000 IDR, `Toko Roti Bulan` | Indonesian incoming transfer. |
| `P-D03` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | QRIS payment IDR 65,000.00 at Kedai Kopi Luma succeeded. Balance IDR 435,000.00. | 2026-12-16T14:40:21.000+07:00 / `1797406821000` | draft: `expense`, 65000 IDR, `Kedai Kopi Luma` | English QRIS debit. |
| `P-D04` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Transfer IDR 2,000,000.00 to Studio Foto Lensa completed. Fee IDR 3,000.00. | 2026-12-16T14:51:28.000+07:00 / `1797407488000` | draft: `expense`, 2000000 IDR, `Studio Foto Lensa` | English transfer out with fee. |
| `P-D05` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Receive IDR 875,000.00 from Koperasi Tani Sela. New balance IDR 1,900,000.00. | 2026-12-16T15:02:35.000+07:00 / `1797408155000` | draft: `income`, 875000 IDR, `Koperasi Tani Sela` | English incoming transfer. |
| `P-D06` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | QRIS di Warung Tiga Daun | Delta Pay: Rp40.000 terbayar pada 16/12/2026 12:05. Saldo Rp560.000. | 2026-12-16T12:05:42.000+07:00 / `1797397542000` | draft: `expense`, 40000 IDR, `Warung Tiga Daun` | Merchant in title, 'terbayar' in body. |
| `P-D07` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Transfer dari Klinik Gigi Bintang | Delta Pay: Rp 175.000,00 diterima. Saldo Rp735.000,00. | 2026-12-16T15:24:49.000+07:00 / `1797409489000` | draft: `income`, 175000 IDR, `Klinik Gigi Bintang` | Income direction and merchant in title. |
| `P-D08` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | QRIS Rp 12.500,00 di Pasar Segar Melati berhasil. Saldo Rp722.500,00. | 2026-12-16T15:35:24.000+07:00 / `1797410124000` | draft: `expense`, 12500 IDR, `Pasar Segar Melati` | Small QRIS with zero decimals. |
| `P-D09` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Kirim Rp1.000.000 ke Toko Buku Rimba berhasil. Biaya admin Rp2.500,00. Saldo Rp2.000.000,00. | 2026-12-16T15:46:31.000+07:00 / `1797410791000` | draft: `expense`, 1000000 IDR, `Toko Buku Rimba` | Millions transfer with admin fee. |
| `P-D10` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Payment at Toko Bunga Kertas: IDR 95,000.00 paid successfully on 16 Dec 2026 16:40. | 2026-12-16T16:40:38.000+07:00 / `1797414038000` | draft: `expense`, 95000 IDR, `Toko Bunga Kertas` | English merchant after 'at' followed by colon. |
| `P-D11` | positive | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Dana masuk Rp 550.000,00 dari Toko Sabun Laut berhasil diterima. | 2026-12-16T16:08:45.000+07:00 / `1797412125000` | draft: `income`, 550000 IDR, `Toko Sabun Laut` | Indonesian credit with 'dari' merchant. |

## 4. Negative cases

### `otp` (3)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-OTP-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Kode OTP Anda: 482913. Jangan bagikan kode ini kepada siapa pun. | 2026-12-16T16:19:52.000+07:00 / `1797412792000` | reject: `otp` | Plain OTP without amount. |
| `N-OTP-02` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Kode OTP transaksi Rp1.250.000: 739201 berlaku selama 5 menit. Jangan bagikan kode ini. | 2026-12-16T16:30:27.000+07:00 / `1797413427000` | reject: `otp` | OTP carrying a transaction amount; must reject before amount parsing. |
| `N-OTP-03` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Verification code 604118 for your Beta Bank authorization. Valid for 10 minutes. | 2026-12-16T16:41:34.000+07:00 / `1797414094000` | reject: `otp` | English OTP wording. |

### `login_security` (3)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-SEC-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Peringatan: login baru pada akun Bank Alpha dari perangkat Android. Bukan Anda? Hubungi kami. | 2026-12-16T16:52:41.000+07:00 / `1797414761000` | reject: `login_security` | New-device login alert. |
| `N-SEC-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Security alert: new device sign-in to Beta Bank at 08:42 WIB. If this was not you, reset your password. | 2026-12-16T08:42:48.000+07:00 / `1797385368000` | reject: `login_security` | English security alert. |
| `N-SEC-03` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Notifikasi keamanan: batas transfer harian diubah menjadi Rp20.000.000. Bukan Anda? Amankan akun. | 2026-12-16T17:14:55.000+07:00 / `1797416095000` | reject: `login_security` | Security setting change with an amount but no transaction. |

### `promo` (3)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-PROMO-01` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Promo akhir pekan: cashback Rp15.000 untuk transaksi pertama di Kedai Kopi Luma! | 2026-12-16T17:25:30.000+07:00 / `1797416730000` | reject: `promo` | Cashback amount plus merchant; not a transaction draft. |
| `N-PROMO-02` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Selamat! Anda mendapat voucher diskon 20% hingga Rp50.000 di Pasar Segar Melati. | 2026-12-16T17:36:37.000+07:00 / `1797417397000` | reject: `promo` | Discount voucher with cap amount and merchant. |
| `N-PROMO-03` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Beta Bank Rewards: earn 2% cashback on IDR 100,000 spend at Toko Roti Bulan this week. | 2026-12-16T17:47:44.000+07:00 / `1797418064000` | reject: `promo` | English promotional cashback offer. |

### `failed` (3)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-FAIL-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Pembayaran Rp35.000 di Kedai Roti Angin GAGAL. Saldo tetap Rp2.100.000,00. | 2026-12-16T17:58:51.000+07:00 / `1797418731000` | reject: `failed` | Explicit failed debit with merchant and amount. |
| `N-FAIL-02` | negative | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Pengajuan pembayaran Rp75.000 ke Bengkel Roda Dua berhasil dibuat, namun transaksi GAGAL diproses. | 2026-12-16T18:09:58.000+07:00 / `1797419398000` | reject: `failed` | Near-miss: 'berhasil dibuat' applies to submission, final state is failed. |
| `N-FAIL-03` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Payment of IDR 250,000.00 at Toko Buku Rimba was declined. No funds were debited. | 2026-12-16T18:20:33.000+07:00 / `1797420033000` | reject: `failed` | English declined payment. |

### `pending` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-PEND-01` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Transfer Rp500.000 ke Koperasi Tani Sela sedang diproses. Status: menunggu konfirmasi. | 2026-12-16T18:31:40.000+07:00 / `1797420700000` | reject: `pending` | In-flight transfer; no settled debit. |
| `N-PEND-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Your IDR 1,200,000 transfer to Studio Foto Lensa is pending confirmation. | 2026-12-16T18:42:47.000+07:00 / `1797421367000` | reject: `pending` | English pending transfer. |

### `balance_reminder` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-BAL-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Saldo Bank Alpha Anda saat ini Rp1.750.000,00. Jaga saldo minimal Rp50.000. | 2026-12-16T18:53:54.000+07:00 / `1797422034000` | reject: `balance_reminder` | Balance only, two amounts, no transaction. |
| `N-BAL-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Low balance alert: Beta Bank account balance is IDR 42,500.00. Top up to avoid disruptions. | 2026-12-16T19:05:01.000+07:00 / `1797422701000` | reject: `balance_reminder` | English low-balance reminder. |

### `bill_reminder` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-BILL-01` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Pengingat tagihan Langganan AwanCampur Rp89.000 jatuh tempo pada 20/12/2026. Aktifkan autodebit. | 2026-12-16T19:15:36.000+07:00 / `1797423336000` | reject: `bill_reminder` | Upcoming bill, not a completed payment. |
| `N-BILL-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Autopay scheduled: IDR 120,000.00 for Kafe Lantai Tiga subscription on 21 Dec 2026. | 2026-12-16T19:26:43.000+07:00 / `1797424003000` | reject: `bill_reminder` | English scheduled autopay reminder. |

### `request_money` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-REQ-01` | negative | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Permintaan uang Rp60.000 dari Toko Sabun Laut menunggu persetujuan Anda. | 2026-12-16T19:37:50.000+07:00 / `1797424670000` | reject: `request_money` | 'dari' denotes requester, not an incoming credit. |
| `N-REQ-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Payment request: Kedai Kopi Luma asks for IDR 45,000.00. Approve to pay. | 2026-12-16T19:48:57.000+07:00 / `1797425337000` | reject: `request_money` | English money request. |

### `summary_or_group` (3)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-SUM-01` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Ringkasan 3 transaksi hari ini: total pengeluaran Rp185.000,00. Buka aplikasi untuk detail. | 2026-12-16T20:00:04.000+07:00 / `1797426004000` | reject: `summary_or_group` | Aggregated daily summary. |
| `N-SUM-02` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha (2 notifikasi) | 2 notifikasi baru: transfer Rp100.000 dan pembayaran Rp27.000. Ketuk untuk lihat detail. | 2026-12-16T20:10:39.000+07:00 / `1797426639000` | reject: `summary_or_group` | Grouped notification with two amounts. |
| `N-SUM-03` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Daily summary: 4 transactions, total debits IDR 640,000.00, total credits IDR 300,000.00. | 2026-12-16T20:21:46.000+07:00 / `1797427306000` | reject: `summary_or_group` | English summary with debit and credit totals. |

### `missing_amount` (3)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-NOAMT-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Pembayaran QRIS di Kedai Kopi Luma berhasil. Terima kasih telah bertransaksi. | 2026-12-16T20:32:53.000+07:00 / `1797427973000` | reject: `missing_amount` | Complete direction and merchant, no amount. |
| `N-NOAMT-02` | negative | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Transfer ke Toko Buku Rimba berhasil dikirim pada 16/12/2026 09:12. | 2026-12-16T09:13:00.000+07:00 / `1797387180000` | reject: `missing_amount` | No amount in Indonesian transfer. |
| `N-NOAMT-03` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Payment at Studio Foto Lensa completed successfully. | 2026-12-16T20:55:07.000+07:00 / `1797429307000` | reject: `missing_amount` | English payment without amount. |

### `ambiguous_amount` (4)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-AMBIG-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Pembayaran Rp25.000,50 di Kedai Roti Angin berhasil. Saldo Rp1.000.000,00. | 2026-12-16T21:05:42.000+07:00 / `1797429942000` | reject: `ambiguous_amount` | Non-zero decimal cents cannot map to whole IDR. |
| `N-AMBIG-02` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Transfer Rp100.000 ke Toko Buku Rimba berhasil. Total debit Rp102.500 termasuk biaya admin. | 2026-12-16T21:16:49.000+07:00 / `1797430609000` | reject: `ambiguous_amount` | Conflicting transfer amount vs total debit. |
| `N-AMBIG-03` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Payment of IDR 75,000.25 at Kafe Lantai Tiga succeeded. | 2026-12-16T21:27:56.000+07:00 / `1797431276000` | reject: `ambiguous_amount` | English non-zero decimal amount. |
| `N-AMBIG-04` | negative | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | Pembayaran Rp 50.000 atau Rp 55.000 di Pasar Segar Melati berhasil diproses. | 2026-12-16T21:39:03.000+07:00 / `1797431943000` | reject: `ambiguous_amount` | Two candidate amounts with no disambiguation. |

### `missing_direction` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-NODIR-01` | negative | `bankalpha_id_formal` | `id.spike.bankalpha` | Bank Alpha | Transaksi Rp50.000 dengan Toko Roti Bulan berhasil pada 16/12/2026 10:40. | 2026-12-16T10:41:10.000+07:00 / `1797392470000` | reject: `missing_direction` | Amount and counterparty but no debit/credit indicator. |
| `N-NODIR-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | IDR 300,000.00 — Studio Foto Lensa. Reference TRX-8812. | 2026-12-16T22:00:45.000+07:00 / `1797433245000` | reject: `missing_direction` | English terse notification with no direction verb. |

### `missing_merchant` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-NOMERCH-01` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Pembayaran Rp45.000 berhasil pada 16/12/2026 11:20. Saldo Rp1.200.000,00. | 2026-12-16T11:20:52.000+07:00 / `1797394852000` | reject: `missing_merchant` | Valid debit and amount, no counterparty or location. |
| `N-NOMERCH-02` | negative | `bankbeta_en_formal` | `id.spike.bankbeta` | Beta Bank | Debit of IDR 90,000.00 successful at 11:25. New balance IDR 910,000.00. | 2026-12-16T11:25:59.000+07:00 / `1797395159000` | reject: `missing_merchant` | 'at 11:25' is a timestamp, not a merchant. |

### `unsupported_format` (2)

| ID | Split | Family | Pkg | Title | Text | postTime (ISO / epoch ms) | Expected | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `N-FMT-01` | negative | `ewalletdelta_qris_transfer` | `id.spike.ewalletdelta` | Delta Pay | TRX\|DEBIT\|17500\|16/12\|REF9912\|OK | 2026-12-16T22:34:06.000+07:00 / `1797435246000` | reject: `unsupported_format` | Pipe-delimited machine string with no prose template. |
| `N-FMT-02` | negative | `ewalletgamma_id_short` | `id.spike.ewalletgamma` | Gamma Wallet | Notifikasi aktivitas #A77B: 25rb terpakai di Kedai Kopi Luma. | 2026-12-16T22:45:13.000+07:00 / `1797435913000` | reject: `unsupported_format` | Abbreviated '25rb' amount not in supported IDR formats. |

## 5. Known caveats for parser design (not resolved by this corpus)

- `N-FAIL-02` contains the word `berhasil` for submission followed by `GAGAL` for the final state; a naive keyword search for `berhasil` will mis-accept it.
- `N-SEC-03` and `N-BAL-01` contain amounts but no transaction; `N-PROMO-01`–`03` contain amount and merchant but no completed debit/credit.
- `N-REQ-01` uses `dari` for the requester of a money request, not an incoming credit counterparty.
- `P-A07`, `P-B07`, and `P-C05` place the merchant in the title while the body contains `ke rekening Anda` / `masuk ke saldo`; the `ke` there is not a merchant marker.
- `P-B06` and `N-NOMERCH-02` use `at <time>`; `at` only introduces a merchant when followed by a counterparty name.
- `N-AMBIG-02` has both a transfer amount and a debit total including admin fee; parser policy must decide whether to reject (frozen expectation here: reject as `ambiguous_amount`).
