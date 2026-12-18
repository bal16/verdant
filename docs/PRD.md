# Product Requirements Document: SpendSense

> **Canonical Source of Truth (v1.0 Core):** This PRD is the authoritative product scope for SpendSense v1.0. Cloud Sync / Google Auth is scheduled for **v1.1**, while expanded modules evaluated in [GAP-vs-spec-2026-09-15.md](./GAP-vs-spec-2026-09-15.md) (Savings Goals/Celengan, Receipt OCR, Daily Reminders, PDF export) are scoped to **v1.1+ / Future Releases**.
>
> **Documentation sync (2026-12-16):** Sections describing the shipped UI now reflect the current app: 3-step onboarding, flat `BalanceHeader` with balance hiding, shared `MonthNavigator`/`DateFieldSheet`, expanded Analytics (8-week trend, weekday spending, cashflow summary), and expanded Transactions browsing (search, calendar, filters). Items tracked separately as app fixes are not marked complete here until their code lands. The same-day grilling decisions (6-month trend closed as superseded; period-complete search with dynamic scope label; persisted balance-hide preference; hybrid Settings PIN entry; user-visible startup polish; B1/A2/D1/I3/I4 deferred to post-v1.0 backlog) are recorded in the affected sections below, with not-yet-implemented code work tracked in [todo/in-progress.md](./todo/in-progress.md).

## Product Overview

**Product Vision:** To provide a fast, offline-first, and privacy-focused personal finance tracker that empowers users to effortlessly manage their money without the friction of complex setups.

**Target Users:** Gen-Z and Millennials looking for a simple, fast, and privacy-focused expense tracking solution.

**Business Objectives:** Focus on user retention and daily active usage through a frictionless, fast tracking experience.

**Success Metrics:**

- Daily Active Users (DAU) and Weekly Active Users (WAU).
- Average time to log a transaction (target: < 5 seconds).
- User retention rate after 30 days.

## User Personas

### Persona 1: Alex (The Budget-Conscious Millennial)

- **Demographics:** 26 years old, Graphic Designer, high technical proficiency.
- **Goals:** Wants to track daily spending to ensure they stay within their monthly limits.
- **Pain Points:** Existing apps are too slow, require internet, or force them to create an account before tracking.
- **User Journey:** Opens the app daily, uses quick-add to log coffee and lunch expenses, checks the dashboard to see remaining balances.

### Persona 2: Sarah (The Privacy-Focused Gen-Z)

- **Demographics:** 21 years old, University Student, mobile-first user.
- **Goals:** Keep track of pocket money and e-wallet balances across multiple apps (Ovo, GoPay, Cash).
- **Pain Points:** Distrusts apps that store financial data on the cloud.
- **User Journey:** Sets up 3 different wallets during onboarding, records income and wallet-to-wallet transfers, tracks daily transport and food, occasionally reviews the analytics page.

## Feature Requirements

| Feature | Description | User Stories | Priority | Acceptance Criteria | Dependencies |
| --- | --- | --- | --- | --- | --- |
| **Local DB Storage** | Offline-first relational database | As a user, I want my data saved locally so I can use the app without internet. | Must (v1.0) | Data persists across app restarts using SQLite (`PRAGMA foreign_keys = ON`, `WAL`). | None |
| **Onboarding Wizard** | First-run setup wizard | As a new user, I want to configure my language, currency, and wallets on first launch. | Must (v1.0) | 3-step setup wizard (Welcome, Wallets, Summary) with AsyncStorage hydration guard, existing-user bypass migration, localized preset categories installed automatically, and optional demo data seeding from the Summary step. | Local DB Storage |
| **Transaction Management** | CRUD for income, expenses, and wallet transfers | As a user, I want to add, edit, and delete income, expenses, and transfers between wallets. | Must (v1.0) | Quick-add modal supports income/expense/transfer segmented control, custom numpad (in active display currency, with a decimal key for non-IDR currencies), notes, bottom-sheet date picker, and wallet picker (source + target for transfers, including a swap action). Atomic balance mutation on create/edit/delete. The Transactions tab supports month navigation, period-scoped text search (the active month/date-range is fully loaded when a query is active, with a dynamic scope label), a spend-calendar view, and type/wallet/category/date-range filters. | Local DB Storage, Wallets Management |
| **Wallets Management** | CRUD for wallets | As a user, I want to create and manage multiple wallets. | Must (v1.0) | Can add/edit/delete wallets (deletion blocked if transactions exist), view total balance in the flat `BalanceHeader`, hide/show balances with the privacy toggle (`isBalanceHidden`, hidden by default on first use and persisted as a user preference thereafter), and filter dashboard transactions by wallet chip (including an explicit “All wallets” chip). | Local DB Storage |
| **Budgets** | Spending limits by expense category (`daily`, `weekly`, `monthly`) | As a user, I want to set flexible spending limits so I don't overspend. | Must (v1.0) | Can set limits per expense category for a specific period (`daily`, `weekly`, `monthly`) and view a 10-segment budget meter: emerald segments while under the near-limit zone, warning-token segments near the limit, rose when over budget, with the spent percentage shown uncapped (excludes `income` and `transfer`). | Local DB Storage |
| **Analytics Dashboard** | Visual charts of monthly spending trends | As a user, I want to see my spending habits visually by month. | Must (v1.0) | Selected month is driven by the shared `MonthNavigator` with a bottom-sheet month picker. The Trends segment shows an 8-week income/expense trend, a pie/donut breakdown filtered strictly to `expense` transactions with synchronized segment/legend selection and drill-down to filtered Transactions, an income/expense/net cashflow summary with month-over-month comparison, and weekday spending totals; plus a `Budgets` sub-segment. | Transaction Management |
| **i18n & Virtual Currency** | Multi-language (`en`/`id`) & display currency (`IDR`/`USD`/`EUR`) | As a user, I want to use the app in my language and preferred display currency. | Must (v1.0) | Instant `en`/`id` switching; virtual currency backed by IDR integer DB anchor; input accepts active display currency and reverse-converts to IDR on save; currency switch blocked offline. | Settings Store |
| **App Lock Security** | On-device Biometrics + 4-digit PIN gate | As a privacy-focused user, I want to lock my financial records on device. | Must (v1.0) | Biometrics-first + SHA-256 hashed 4-digit PIN stored in `expo-secure-store` (`app_pin_hash`), overlay lock (preserving navigation stack), 5 attempts / 30s persistent cooldown. | Settings Store |
| **Local True Sync & CSV Export** | Offline JSON LWW merge & CSV spreadsheet export | As a user, I want to back up, export, and merge my data locally without cloud accounts. | Must (v1.0) | Export/Import JSON with LWW (`updated_at`), two-way `tombstones` sync, FK-safe import order (`categories` → `wallets` → `budgets` → `transactions`), and atomic post-merge wallet balance recalculation; export transactions to CSV. | Local DB Storage |
| **Cloud Sync & Google Auth** | Backup and sync data across devices via cloud | As a user, I want to back up my data safely to the cloud. | Should (v1.1) | Authenticate with Google (invite allowlist) and sync data automatically between devices via batch LWW push/pull against a custom backend, with a read-only web dashboard and account panel. **Status (2026-12-18): the server + web dashboard are implemented locally in `web/`, and the mobile cloud client is implemented locally too (Google sign-in, foreground/manual push/pull, first-login adoption + identity guard, runtime server URL); deployment to Cloudflare Workers + Neon PostgreSQL is deferred until the owner returns. Local JSON sync remains the mobile offline path.** | Auth Provider, Local True Sync |

## User Flows

### Flow 1: First-Run Onboarding

1. App boots, completes Drizzle migrations, fonts, and Zustand AsyncStorage hydration (`_hasHydrated`).
2. If existing SQLite wallets already exist, `hasCompletedOnboarding` auto-migrates to `true` and navigates to `/(tabs)/dashboard`.
3. Otherwise, app redirects to `/onboarding` (3 steps):
   - Step 1 — Welcome: Select Language (`en`/`id`) and Display Currency (`IDR`/`USD`/`EUR`). Switching to `USD`/`EUR` fetches live exchange rate (if offline, switch is blocked and stays on `IDR`; can be changed later in Settings).
   - Step 2 — Wallets: Customize Wallets (name, type, icon, initial balance in active Display Currency; minimum 1 wallet).
   - Step 3 — Summary: Recap of language/currency/wallet/category counts, plus the optional Demo Data toggle (default OFF) with a warning when a non-zero initial balance would be modified by demo data. Localized preset categories are installed automatically (minimum 1 expense & 1 income) and can be customized afterwards from **Settings → Manage Categories**.
   - Finalize — reverse-converts initial balances to IDR integers, writes wallets/categories (and optional demo data mapped to configured wallets/categories) in one atomic transaction, sets `hasCompletedOnboarding: true`, and redirects to `/(tabs)/dashboard`. Skip on Steps 1–2 confirms and finalizes immediately with localized defaults and Demo Data OFF.

### Flow 2: Quick Add / Edit Transaction

1. User taps the "+" quick-add tab button from anywhere in the app to open the Transaction Modal (`app/add-transaction.tsx`).
2. User toggles `Expense` / `Income` / `Transfer`.
   - For `Expense` / `Income`: selects a matching category and source wallet.
   - For `Transfer`: selects source wallet (`wallet_id`) and target wallet (`target_wallet_id`, distinct from source).
3. User enters the amount in the active **Display Currency** using the custom numpad, picks a date (default today), and adds an optional note.
4. User taps "Save". The app reverse-converts the amount to a whole **IDR integer** (`Math.round(displayAmount / exchangeRate)`), commits the transaction, and atomically updates the affected wallet balance(s) in SQLite.
   - *Alternative path:* User dismisses the modal (cancels action).
   - *Error state:* If amount `<= 0` (or transfer source equals target), show validation feedback and block save.

### Flow 3: Managing Budgets

1. User navigates to the "Analytics" tab and switches to the "Budgets" segment.
2. User taps "+ Create New Budget".
3. User selects an expense category, chooses a period (`daily`, `weekly`, `monthly`), and enters a limit amount (in active Display Currency, saved as IDR integer).
4. User taps "Save".
5. Budget card appears with a 10-segment meter calculating expense totals dynamically: the first seven segments use the primary (emerald) token, segments eight to ten use the warning token while at or under the limit, and all filled segments turn rose when over budget. The displayed percentage is not capped at 100%, and the remaining/overage amount is shown as localized text.

### Flow 4: Managing Wallets

1. User navigates to the "Settings" tab and taps "Manage Wallets" (or the Manage Wallets chip on the Dashboard), which opens the `/wallets` modal screen.
2. User views the list of current wallets and their balances (masked while balance hiding is on).
3. User taps the "New Wallet" button to open the Wallet Form bottom sheet (`WalletSheet`).
4. User enters a name, initial balance, type (`cash` | `bank` | `e-wallet`), and selects an icon, then taps "Save".
5. Alternatively, user taps an existing wallet to edit its details or delete it. Deletion is blocked if the wallet has transaction history.

### Flow 5: App Lock

1. User enables App Lock in Settings → Security (if no PIN exists, prompted to set & confirm a 4-digit PIN first; PIN is SHA-256 hashed and stored in `expo-secure-store` under `app_pin_hash`).
2. On cold start or returning from `background` → `active` (ignoring `inactive` → `active` biometric prompts), `<AppLockGate>` renders `<AppLockScreen>` as a full-screen overlay above `<Stack>` without unmounting navigation state.
3. Biometrics prompts automatically if available; otherwise user unlocks via 4-digit PIN (5 failed attempts trigger a 30-second persistent cooldown).

## Non-Functional Requirements

### Performance

- **Load Time:** App should start and show the dashboard in < 2 seconds.
- **Concurrent Users:** N/A (offline-first, single user per device).
- **Response Time:** Writing a transaction to SQLite and updating UI should be < 100ms.

### Security

- **Authentication:** Local App Lock (Biometrics + hashed PIN in `expo-secure-store`) in v1.0. Google Auth for v1.1.
- **Authorization:** N/A (single user app).
- **Data Protection:** Financial data remains on-device in SQLite. PIN hashes are never stored in AsyncStorage or SQLite. No telemetry on financial data.

### Compatibility

- **Devices:** iOS and Android mobile phones.
- **Browsers:** N/A (React Native mobile app; SecureStore/App Lock auto-disabled on web).
- **Screen Sizes:** Optimized for standard mobile screen sizes (iPhone SE up to Pro Max, standard Androids).

### Accessibility

- **Compliance Level:** WCAG 2.1 AA (Target).
- **Specific Requirements:** Light/Dark/System theme contrast compliance, dynamic text sizing, VoiceOver/TalkBack labels for transaction values and App Lock inputs.

## Technical Specifications

### Frontend

- **Technology Stack:** Expo SDK 54, React Native 0.81, Expo Router v6, Zustand v5 for state.
- **Design System:** NativeWind v4 (TailwindCSS) with custom UI primitives supporting Obsidian & Emerald Dark Luxury + Light/System themes.
- **Responsive Design:** Mobile-first layout using SafeArea insets.

### Backend & Local Storage

- **Technology Stack:** Local SQLite via `expo-sqlite` v16 for the mobile app (only public read-only exchange rate API for Virtual Currency). A custom backend for Cloud Sync (TanStack Start on `@cloudflare/vite-plugin`, Better Auth, Drizzle/PostgreSQL) is implemented locally in `web/` but not yet deployed; the mobile cloud client is implemented locally (not deployed) and local JSON sync remains the offline path.
- **API Requirements:** Frankfurter API (`api.frankfurter.app`, fallback `api.exchangerate.host`) for currency rates. The Cloud Sync push/pull API is implemented in `web/` (locally; production deployment to Cloudflare Workers + Neon is deferred).
- **Database:** Drizzle ORM managing 5 tables: `wallets`, `categories`, `transactions`, `budgets`, and `tombstones`.

### Infrastructure

- **Hosting:** App stores (Google Play, Apple App Store) via Expo EAS.
- **Scaling:** N/A (client-side processing).
- **CI/CD:** GitHub Actions with Expo EAS Build for automated checks and APK/AAB/IPA generation.

## Analytics & Monitoring

- **Key Metrics:** Daily Active Users, Retention Rate.
- **Events:** App Open, Transaction Added, Budget Created, Theme Changed.
- **Dashboards:** Basic analytics provided by app store consoles or opt-in anonymous telemetry (e.g., PostHog/Sentry).
- **Alerting:** Crashlytics / Sentry alerts for fatal app crashes.

## Release Planning

### MVP (v1.0 — Core Offline-First)

- **Features:** 3-step Onboarding Wizard, Income/Expense/Transfer tracking with Transactions search/calendar/filters, Wallet CRUD & Dashboard filtering with balance hiding, Flexible Budgets (`daily`/`weekly`/`monthly`), Monthly Analytics (`MonthNavigator`, 8-week trend, weekday spending, cashflow summary), i18n (`en`/`id`) & Virtual Currency (`IDR`/`USD`/`EUR`), App Lock (Biometrics + SecureStore PIN), Light/Dark/System themes, Local True Sync (JSON LWW + 2-way Tombstones), Export CSV.
- **Timeline:** Active release target.
- **Success Criteria:** App runs flawlessly offline without crashes or balance drift. Users can fully manage their personal finances locally.

### Future Releases

- **v1.1:** Cloud Sync & Google Auth — custom backend on Cloudflare Workers + Neon PostgreSQL (server + web dashboard + mobile cloud client implemented locally, deployment deferred until the owner returns), plus optional local daily reminders.
- **v1.2+:** Savings Goals / Celengan (sinking funds), Semi-auto Receipt OCR, cross-device budget sharing, PDF export, SQLCipher DB encryption. (A separate 6-month calendar trend was closed on 2026-12-16 as superseded by the shipped 8-week trend + weekday chart; post-v1.0 UI polish items B1/A2/D1/I3/I4 are tracked in [todo/planned.md](./todo/planned.md).)

## Open Questions & Assumptions

- **Resolved — Question 1 (v1.1):** Custom backend — TanStack Start on `@cloudflare/vite-plugin` for Cloudflare Workers with Neon PostgreSQL (Google Drive `appDataFolder` and Supabase were rejected in the approved spec). Deployment is deferred until the owner returns; the mobile cloud client is implemented locally but not deployed, and local JSON sync remains the offline path.
- **Resolved — Currency Model:** Support multiple display currencies (`IDR`, `USD`, `EUR`) via Virtual Conversion anchored permanently to whole **IDR integers** (not cents) in SQLite. Form inputs accept the active Display Currency and reverse-convert to IDR on save.
- **Resolved — MVP Scope vs 2026-09-15 Audit:** Confirmed v1.0 stays on Core Offline-First scope; Celengan, OCR, Reminders, and Cloud Backup remain in v1.1+ (see [GAP-vs-spec-2026-09-15.md](./GAP-vs-spec-2026-09-15.md)).
- **Assumption 1:** Users are willing to trust local storage + manual JSON/CSV backup in v1.0 without immediate cloud backups.
- **Assumption 2:** The 5-table schema (`updated_at`, `synced_at`, `tombstones`) provides the foundation for v1.1 Cloud Sync.

## Appendix

### Competitive Analysis

- **Competitor 1 (Wallet by BudgetBakers):** Strengths: Rich features, bank sync. Weaknesses: Cluttered UI, slow, requires account.
- **Competitor 2 (Money Manager):** Strengths: Great offline capabilities. Weaknesses: Outdated UI design.

### User Research Findings

- **Finding 1:** Speed of entry is the most critical factor for expense trackers.
- **Finding 2:** Gen-Z users highly value aesthetic, dark-mode ready interfaces.

### Glossary

- **Offline-First:** An architecture where the app works fully locally and syncs optionally when online.
- **Zustand:** A small, fast, and scalable state-management solution for React.
- **Virtual Conversion:** Presenting IDR-anchored database amounts in another currency using a cached exchange rate without mutating stored base values.
