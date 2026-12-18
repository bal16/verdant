# GAP Analysis — Money Tracker vs Spek 2026-09-15

> **Keputusan Terkunci (2026-12-05 — Opsi B / Core v1.0):**
> - **Source of Truth v1.0:** [PRD.md](./PRD.md) (Core Offline-First: Transaksi `income/expense/transfer`, Wallets, Budgets fleksibel `daily/weekly/monthly`, Analytics `MonthPicker`, i18n/Virtual Currency, App Lock, Onboarding, Local True Sync JSON + CSV Export).
> - **Divergensi yang Dipertahankan:** Transaksi `transfer` + `target_wallet_id`, Budget fleksibel (`daily/weekly/monthly`), Multi-currency virtual (`IDR` base integer), serta `tombstones` + Local True Sync.
> - **Ditunda ke v1.1+ / Future:** Cloud Sync & Google Auth (v1.1), Reminder lokal (v1.1), Celengan/Savings Goals, Receipt OCR, tren 6 bulan, & PDF Export (v1.2+).
> - Dokumen ini disimpan sebagai arsip audit perbandingan terhadap spek eksternal `new_proj/docs/superpowers/specs/2026-09-15-money-tracking-design.md` (di luar repo ini).
>
> **Status update (2026-12-16):** Isi audit di bawah adalah snapshot per 2026-09-15 dan sebagian sudah tidak menggambarkan kode saat ini. Yang sejak itu sudah ada di app (App Win, didokumentasikan di PRD/features): onboarding berfungsi (kini 3 step, `app/onboarding.tsx:31`), tren 8 minggu + weekday chart (bukan tren 6 bulan — item itu tetap v1.2+), text search Transactions dalam periode yang dimuat, preset kategori onboarding terlokalisasi en/id, dan meter budget yang menampilkan persentase di atas 100%. Yang tetap belum ada dan sengaja ditunda oleh keputusan Core v1.0 di atas: Celengan, OCR struk, reminder, Cloud Sync/Google Drive, PDF export, guard tanggal masa depan, toast sukses, unique budget `year_month`, dan copy-bulan-lalu. Perbaikan app yang sedang berjalan (dashboard recent scope, bulan BudgetsView, refresh budget, FK wallet, layout kategori, PIN Settings, startup polish) belum dinyatakan selesai dalam catatan ini sampai kodenya benar-benar mendarat.

- **Tanggal audit:** 2026-09-15
- **Spek acuan:** `new_proj/docs/superpowers/specs/2026-09-15-money-tracking-design.md:1-211`
- **Repo diaudit:** `/home/bal/workspace/project/money-tracker`
- **Metode:** read-only audit (schema, services, store, UI, deps, grep `savings|receipt|ocr|notif|google-signin|Drive`)
- **PRD pembanding:** `money-tracker/docs/PRD.md:1-167`

## 1. Ringkasan eksekutif

Core transaksi/wallet/budget/analytics **sudah jalan ~70%**, tapi **3 modul spek All-in MVP belum ada sama sekali**: Celengan (`savings_goals/deposits`), OCR struk (`receipts + ML Kit + parser`), Reminder lokal + Backup Drive.

| Area spek | Status | Keterangan singkat |
|---|---|---|
| 5.1 Catat cepat | ✅ Sebagian besar done | Numpad + validasi + ledger transaksional jalan |
| 5.2 Budget bulanan/kategori | ⚠️ Done dengan model beda | Period `daily/weekly/monthly+start/end`, bukan `YYYYMM unik` |
| 5.3 Celengan / sinking fund | ❌ Missing 100% | Tidak ada tabel, service, store, UI |
| 5.4 OCR semi-auto | ❌ Missing 100% | Tidak ada dep, tabel `receipts`, parser, UI koreksi |
| 5.5 Reminder harian | ❌ Missing 100% | Hanya `Haptics`, tidak ada `expo-notifications` |
| 5.6 Backup Google Drive | ❌ Missing (mock lokal saja) | Hanya export JSON/CSV lokal + toggle dummy v1.1 |
| IA Layar MVP §6 | ⚠️ 6/9 ada | Onboarding, Tabungan, Laporan 6-bulan, Pengaturan backup belum lengkap |
| NFR §7 / Error §8 / Test §9 | ⚠️ Parsial | Offline + SecureStore OK, DB encryption, reminder fallback, OCR test belum |

> Catatan penyelarasan: `docs/PRD.md:129,135` sengaja menggeser Cloud Sync/Google Auth ke `v1.1`, bertentangan dengan spek `All-in MVP §10, §5.6`. Ini keputusan terbesar yang harus dikunci ulang.

## 2. Model data: spek §4 vs `db/schema.ts`

Spek `spek:62-72` meminta 8 tabel. Realita `money-tracker/db/schema.ts:1-158` hanya 5:

| Spek §4 | Implementasi aktual | Gap / dampak |
|---|---|---|
| `wallets(id,name,type_cash_bank_ewallet,created_at)` | ✅+ekstra `money-tracker/db/schema.ts:7-22`: `icon,balance,initialBalance,updatedAt` | OK, ekstra `balance` didukung `services/ledger.service.ts:18-35` |
| `categories(id,name,icon,type_expense_income,is_default)` | ✅+ekstra `schema.ts:27-40`: `color,createdAt,updatedAt`, tanpa `is_default` | Minor: tidak ada flag default; seed selalu insert jika kosong `db/seeds/category.ts:74-82` |
| `transactions(id,wallet_id,category_id,amount_integer,type,date_iso,note,created_at,updated_at)` | ✅+ekstra `schema.ts:45-66`: `targetWalletId,syncedAt`, `type` ada `transfer` | Divergen: `transfer` tidak ada di spek; `amount` integer positif divalidasi `db/validation.ts:27-33` — bagus |
| `budgets(id,year_month_YYYYMM,category_id,limit_integer,created_at)` unik `(year_month,category)` | ⚠️ Beda model `schema.ts:71-88`: `categoryId,amount,period daily\|weekly\|monthly,startDate,endDate` | **Major:** tidak ada `year_month`, tidak ada unique constraint, tidak ada reset otomatis bulanan; copy-bulan-lalu belum ada |
| `savings_goals(id,name,target_integer,deadline,icon,created_at,is_archived)` | ❌ Tidak ada | **Blocker celengan** |
| `savings_deposits(id,goal_id,amount,date,note,source_wallet_id)` | ❌ Tidak ada | **Blocker celengan** |
| `receipts(id,transaction_id_unique,photo_uri_local,ocr_raw_text,ocr_total/date/merchant,confidence,created_at)` | ❌ Tidak ada | **Blocker OCR** |
| `settings(key,value)` untuk `reminder_time,backup_auto,last_backup_at,active_google_account` | ❌ Tidak ada tabel; diganti `store/useSettingsStore.tsx:8-32` (`language,displayCurrency,exchangeRate,lastRateUpdatedAt,isAppLockEnabled` via AsyncStorage) | **Major:** kunci spek hilang semua |
| — (tambahan) | `Tombstones(id,tableName,deletedAt)` `schema.ts:93-99` | Ekstra untuk sync LWW, di luar spek offline-murni `spek:20-25` |

Aturan integritas `spek:73-77`:
- ✅ `amount_integer >0` ditegakkan `db/validation.ts:28,41`.
- ⚠️ Hapus transaksi cascade receipt tidak bisa dinilai (tabel `receipts` tidak ada); hapus transaksi revert balance benar `services/transaction.service.ts:352-366`.
- ⚠️ Backup dump JSON + foto `spek:77` belum: `services/sync.module.ts:79-94` hanya dump 5 tabel tanpa foto; restore merge LWW bukan overwrite setelah backup darurat.

Default kategori `spek:79`:
- Spek ID: Makan, Transport, Belanja, Tagihan, Hiburan, Kesehatan, Pendidikan, Tabungan, Lainnya + Gaji/Bonus/Lainnya.
- Aktual `db/seeds/category.ts:15-72`: `Food & Drinks, Transportation, Entertainment, Bills & Utilities, Shopping, Salary & Commissions, Investment, Others` (EN, 8 item). Missing Kesehatan/Pendidikan/Tabungan/Bonus, bahasa EN vs spek ID.

## 3. Fitur §5

### 5.1 Catat cepat — ✅ 85%
- Ada: `app/add-transaction.tsx:1-170`, `hooks/useTransactionForm.ts:12-181`, `components/numpad.tsx`, `AmountDisplay,CategorySelector,WalletSelector`, default expense + tanggal hari ini `useTransactionForm.ts:33-38`, validasi zod `useTransactionForm.ts:110-115`, save transaksional `services/transaction.service.ts:280-305`.
- Gap kecil:
  1. Spek: tanggal max H+0 (`spek:169`). Aktual: `transactionDate` bebas di-set user, tidak ada guard masa depan.
  2. Spek: sukses toast + update home sisa budget. Aktual: langsung `dismiss()` tanpa toast eksplisit; home refresh via store.
  3. Spek: wallet default “Dompet Utama”. Aktual: default `wallets[0]` (`useTransactionForm.ts:63`).

### 5.2 Budget bulanan — ⚠️ 60% (model beda)
- Ada: `services/budget.service.ts:29-96` agregasi `sum expense` per range + `percentage/isOverBudget`, UI `components/analytics/budgets-view` + `components/budgets/`, tab `app/(tabs)/analytics.tsx:132-134`.
- Gap:
  1. Tidak ada `year_month`, unique `(year_month,category)`, reset otomatis, copy-bulan-lalu (`spek:90-96`).
  2. Status aman/waspada/jebol `>20%/<=20%/>100%` belum: aktual hanya `percentage min 100` + `isOverBudget` (`budget.service.ts:86-87`).
  3. Notifikasi 80%/100% sekali per kategori per bulan belum (tidak ada notif sama sekali).
  4. Edit/hapus transaksi update budget: parsial — budget dihitung ulang via query, tapi `services/transaction.service.ts:320-343` hanya revert/apply ledger jika amount/type/wallet berubah, tidak jika tanggal/kategori berubah (kategori berubah tidak sentuh wallet tapi harusnya pengaruhi budget — tertutup karena budget query ulang, namun tidak ada invalidasi eksplisit selain `sync:completed`).

### 5.3 Celengan / sinking fund — ❌ 0%
Grep `savings_goals|savingsGoals|savings_deposits` = nol. Tidak ada tabel, `validation.ts`, service, store (`store/` hanya `useBudget,Category,Settings,Sync,Transaction,Wallet`), UI, maupun aturan `total setor <= target`, withdraw, estimasi/bulan, tombol “sisihkan dari sisa budget” (`spek:100-104`).

### 5.4 OCR — ❌ 0%
- `package.json:19-77` tidak ada `expo-image-picker`, `@react-native-ml-kit/text-recognition`, `expo-file-system` ada tapi tidak dipakai untuk foto struk.
- Tidak ada tabel `receipts`, parser regex `total|jumlah|grand total|merchant|dd/mm/yyyy`, UI koreksi prefilled + confidence, fallback `ocr_failed`, warning duplikat 24 jam, feature-flag `OCR_ENABLED` (`spek:110-126`).
- Satu-satunya file-system adalah backup JSON/CSV (`services/sync-file.adapter.ts:44-64`).

### 5.5 Reminder — ❌ 5% (hanya haptics)
Grep `notif` hanya `Haptics.notificationAsync` (mis. `app/(tabs)/settings.tsx:91`, `components/settings/security-section.tsx`). Tidak ada `expo-notifications`, jadwal 21:00, skip-jika-sudah-catat, reminder 80%/jebol/H-7/H-1/backup>7 hari, izin onboarding, fallback in-app (`spek:129-134`).

### 5.6 Backup Google — ❌ 15% (lokal saja)
- Ada: export/import JSON lokal + CSV via `Share/DocumentPicker` (`services/sync-file.adapter.ts:12-93`, `components/settings/sync-card.tsx:12-43`, `services/sync.module.ts:14-94` LWW + `EventBus sync:completed`).
- Gap vs `spek:136-142`: tidak ada `@react-native-google-signin/google-signin`, scope Drive `appDataFolder`, backup `backup-YYYYMMDD-HHmm.json` + folder foto, auto mingguan WiFi+charging, `last_backup_at`, list/restore + backup darurat + timpa setelah konfirmasi, namespace per `accountId`. Toggle Cloud Sync saat ini dummy: `components/settings/sync-card.tsx:45-51` alert “fully available in v1.1”.

## 4. Layar IA §6

| Spek §6 | Aktual | Status |
|---|---|---|
| Onboarding (izin notif, wallet utama, budget awal) | Tidak ditemukan screen onboarding | ❌ |
| Home: ringkasan hari/bulan, sisa top-3, celengan top-2, FAB | `app/(tabs)/dashboard.tsx:14-104` balance + 5 transaksi terakhir + wallet filter | ⚠️ sisa budget & celengan belum |
| Transaksi list + filter/search/edit/hapus | `app/(tabs)/transactions.tsx` + `getTransactions` cursor+filter `transaction.service.ts:31-174` | ✅ search perlu verifikasi |
| Tambah/Edit + entry OCR | `app/add-transaction.tsx` ada, entry OCR belum | ⚠️ |
| Budget list + set limit + copy bulan lalu | List + create ada, copy belum | ⚠️ |
| Tabungan list/detail/setor/tarik | Tidak ada | ❌ |
| Laporan: total masuk/keluar/bulan, per kategori bar, tren 6 bulan, CSV opsional V1.1 | `app/(tabs)/analytics.tsx:55-138` pie + per kategori 1 bulan + budgets tab; CSV sudah ada duluan via `sync-file.adapter.ts:12-42` | ⚠️ tren 6 bulan belum |
| Pengaturan: kategori, wallet, reminder, backup, hapus data | `app/(tabs)/settings.tsx:25-134` wallet + prefs + security + hapus semua; reminder & backup Drive belum | ⚠️ |

## 5. NFR §7, Error §8, Test §9

- Offline 100% 5.1–5.5: ✅ untuk yang sudah ada (SQLite lokal `db/client.ts:1-11`); OCR/reminder tidak bisa dinilai.
- Performa `<2s buka, <300ms save, <5s OCR`: ⚠️ save transaksional sudah ringan; belum ada benchmark; OCR N/A.
- Privasi: ✅ lokal-only + `expo-secure-store` untuk PIN (`services/secure-pin.ts`); foto belum ada.
- Storage warning >500MB: ❌ belum.
- Keamanan: ⚠️ token di SecureStore OK, DB tidak dienkripsi sesuai spek (risiko dicatat, V1.1 SQLCipher).
- Error handling: ✅ nominal 0 ditolak (`validation.ts:28`); ⚠️ `ocr_failed`, restore-validasi-batal, reminder fallback, future-date, duplikat OCR 24 jam — semua belum / N/A.
- Testing: ❌ belum ditemukan unit parser 20+ struk, integration budget/goal/backup round-trip, manual airplane-mode checklist.

## 6. Dependensi hilang (dari `money-tracker/package.json:19-87`)

Wajib spek tapi tidak ada:
- `expo-image-picker` + kompresi (`expo-file-system` sudah ada `~19.0.24`)
- `@react-native-ml-kit/text-recognition` (atau setara) + `OCR_ENABLED` flag
- `expo-notifications` (scheduled local)
- `@react-native-google-signin/google-signin` + `google drive appDataFolder` client
- (opsional) `expo-local-authentication` sudah ada — bisa untuk app-lock, bukan pengganti reminder/backup.

## 7. Divergensi yang mungkin disengaja (perlu kunci)

1. `transfer` antar wallet + `LedgerService` (`ledger.service.ts:19-27`) — di luar spek, tapi berguna. Pertahankan? Jika ya, update spek.
2. `Tombstones` + `SyncModule` LWW + `syncedAt` — mengarah ke sync multi-device, padahal spek non-tujuan `spek:20-25`. PRD `docs/PRD.md:110,135` juga menunda sync ke v1.1. Hapus atau pertahankan sebagai fondasi v1.1?
3. Multi-currency virtual (`IDR base`, display `IDR/USD/EUR` di `store/useSettingsStore.tsx:5-32`, `lib/currency-utils.ts`) — melebihi spek `IDR default`. Sudah bagus, tinggal dokumentasikan.
4. Kategori EN 8 item vs ID 12 item — selaraskan ke spek atau pertahankan EN + i18n (`lib/i18n.ts`)?
5. Budget fleksibel `daily/weekly/monthly` (PRD `docs/PRD.md:40`) vs spek kaku bulanan — pilih satu.

## 8. Rekomendasi prioritas

**Opsi A — Kejar spek All-in (4 minggu, sesuai `spek:183-188`):**
1. M1: Selaraskan `budgets` → `year_month` unik + copy-bulan-lalu + status 20%/100% (tanpa hapus period bila PRD dipertahankan — tambah kolom migrasi).
2. M2: `savings_goals/deposits` + UI setor/tarik + guard target + progress.
3. M3: `receipts` + image-picker + ML Kit + parser ID + layar koreksi + `OCR_ENABLED`.
4. M4: `expo-notifications` + `settings` kunci reminder + Google Drive `appDataFolder` + foto backup + onboarding.

**Opsi B — Turunkan spek ke realita (rilis Core dulu):**
1. Update spek: Core = transaksi/wallet/budget/analytics + export lokal; tandai OCR/reminder/Drive/celengan sebagai V1.1 dengan flag.
2. Tambah guard kecil yang murah: blok tanggal >H+0, toast sukses, unique budget per bulan, seed kategori ID.
3. Hapus/tandai `Tombstones/sync` sebagai eksperimental v1.1 agar tidak membingungkan audit offline-murni.

**Langkah verifikasi berikutnya (tanpa kode):** `npx tsc --noEmit`, `expo lint`, uji airplane-mode manual, cek `drizzle/` migrasi terakhir mencakup kolom baru bila M1/M2 diambil.
