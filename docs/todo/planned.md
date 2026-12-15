# Planned (To Do)

## v1.1

- [ ] **[Settings & Sync]** Cloud Sync & Google Auth (upgrade from Local JSON True Sync to automated cloud backup/sync using `synced_at`, `updated_at`, and `tombstones`).
- [ ] **[Engagement]** Local daily reminders (`expo-notifications`, optional).

## v1.2+ / Future

- [ ] **[Savings]** Savings Goals / Celengan (sinking funds with target progress & deposits/withdrawals).
- [ ] **[Transactions]** Semi-automatic Receipt OCR (`expo-image-picker` + on-device ML Kit text recognition).
- [ ] **[Analytics]** PDF report export. (The former “6-month trend charts” item was closed on 2026-12-16 as superseded by the shipped 8-week `TrendChart` + `WeekdayChart`.)
- [ ] **[Security]** Optional SQLCipher database encryption.
- [ ] **[Collaboration]** Cross-device budget sharing.

## Research / Spike

- [ ] **[AI]** Spike riset AI text/voice untuk quick insert transaksi (kandidat utama), conversational search read-only, dan desain manipulasi data terjaga — corpus, perbandingan kandidat STT/parser, prototype terbatas, penilaian privasi, dan keputusan go/no-go. Bukan komitmen fitur; detail di [spec](../superpowers/specs/2026-12-16-ai-quick-insert-research-design.md) dan [plan](../superpowers/plans/2026-12-16-ai-spike-research.md).
- [ ] **[Transactions]** Spike riset notification-based quick insert (Android): deteksi transaksi dari notifikasi bank/e-wallet via Notification Listener, parsing template deterministik, dan notifikasi SpendSense yang membuka form terisi saat diketuk — kelayakan izin, parsing, dedupe, privasi/policy, dan verdict Android-only. Bukan komitmen fitur; detail di [spec](../superpowers/specs/2026-12-16-notification-quick-insert-research-design.md) dan [plan](../superpowers/plans/2026-12-16-notification-spike-research.md).

## Post-v1.0 UI backlog (deferred 2026-12-16)

Deferred during the 2026-12-16 grilling session — tracked here so they are neither lost nor mistaken for v1.0 defects:

- [ ] **[Dashboard]** (B1) Cashflow strip on the Dashboard (period income / expense / net, respecting the selected wallet). Deferred: Analytics already provides the cashflow summary; Dashboard stays hero-balance + chips for now.
- [ ] **[UI]** (A2) One shared `ScreenHeader` pattern across screens (tab screens, stack screens with back button, month screens via `MonthNavigator`).
- [ ] **[Analytics]** (D1) Donut polish: thin share bar under legend rows and percent shown in the donut center for the selected category.
- [ ] **[Onboarding]** (I3/I4) Wallet rows use the shared `ListRow`, and onboarding editing reuses the shared wallet/category bottom sheets instead of the onboarding-only modal.
