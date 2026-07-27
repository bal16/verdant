# Planned (To Do)

- [ ] [Transactions] Transaction editing & deletion: Services exist, but no UI triggers.
- [ ] **[Issue 2]** `[MVP] Tech Debt: Implementasi Zod & Drizzle-Zod untuk Validasi Data & DTO` (Ganti manual DTO dengan `z.infer`, validasi form sebelum masuk DB).
- [ ] **[Issue 3]** `[MVP] Tech Debt: Pindahkan Pembuatan ID ke Service Layer & Gunakan CUID2` (Hapus `randomUUID` dari schema, gunakan `@paralleldrive/cuid2` di service layer).
- [ ] **[Issue 1]** `[MVP] Bug/Feature: Otomatis Update Saldo Dompet saat Transaksi Dibuat/Dihapus` (Pemasukan/Pengeluaran harus sinkron ke saldo dompet di `transaction.service.ts`).
- [ ] [Wallets] Wallet picker in sheet: Build a horizontal scrollable list of wallet chips above the Category section.
- [ ] [Wallets] Wallet CRUD UI: No screen to create/edit wallets.
- [ ] [Wallets] Total balance calculation: `BalanceCard` is static (Rp100.000.000). Needs to compute from `useWalletStore`.
- [ ] [Budgets] Budget CRUD from UI: No create/edit form. "+ Create New Budget" button has no handler.
- [ ] [Dashboard & Analytics] Analytics screen: Empty placeholder.
- [ ] [Dashboard & Analytics] key={index} anti-pattern: Dashboard uses array index as key instead of IDs.
- [ ] [Settings & Sync] Delete records: Button exists, no handler.
- [ ] [Settings & Sync] Cloud sync (Planned for v1.1): Mock only (1.5s delay). `syncedAt` column exists in DB but no logic uses it. Real API, Google Auth, and conflict resolution needed.
