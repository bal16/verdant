# Completed

- [x] [Transactions] Add expense transaction
- [x] [Transactions] Add income transaction (UI toggle)
- [x] [Transactions] Notes input wired to state
- [x] [Transactions] Category selection
- [x] [Transactions] Local DB Storage
- [x] [Wallets] Wallet list on dashboard
- [x] [Dashboard & Analytics] Dashboard basic layout
- [x] [Settings & Sync] Theme toggling (Light/Dark/System) via `ThemeProvider`
- [x] **[Issue 1]** `[MVP] Bug/Feature: Otomatis Update Saldo Dompet saat Transaksi Dibuat/Dihapus` (Pemasukan/Pengeluaran harus sinkron ke saldo dompet di `transaction.service.ts`).
- [x] **[Issue 2]** `[MVP] Tech Debt: Implementasi Zod & Drizzle-Zod untuk Validasi Data & DTO` (Ganti manual DTO dengan `z.infer`, validasi form sebelum masuk DB).
- [x] **[Issue 3]** `[MVP] Tech Debt: Pindahkan Pembuatan ID ke Service Layer & Gunakan CUID2` (Hapus `randomUUID` dari schema, gunakan `@paralleldrive/cuid2` di service layer).
- [x] **[Issue 3 UI]** `[MVP] UI: Fitur Edit dan Hapus Transaksi (Transaction Sheet)`
- [x] **[Issue 4]** `[MVP] UI: Buat Fitur Pilih Dompet (Wallet Picker) di Form Transaksi`
- [x] **[Issue 5]** `[MVP] UI: Kelompokkan Daftar Transaksi Berdasarkan Tanggal (SectionList)`
- [x] **[Issue 6]** `[MVP] UI: Perbaikan Total Saldo & Daftar Dompet di Dashboard`
- [x] **[Issue 7]** `[MVP] Analytics: Tambahkan Filter Bulan & Tahun untuk Laporan`
