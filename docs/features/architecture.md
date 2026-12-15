# Architecture Overview: SpendSense

**Platform:** React Native (Expo SDK 54) ·
**Storage:** expo-sqlite + Drizzle ORM ·
**State:** Zustand ·
**UI:** NativeWind (TailwindCSS)

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Expo SDK 54 / React Native 0.81 |
| Navigation | Expo Router v6 (file-based) |
| Database | `expo-sqlite` v16 (synchronous API) |
| ORM | `drizzle-orm` 1.0.0-rc.4 |
| State Management | `zustand` v5 |
| Data Validation | `zod` + `drizzle-zod` |
| Styling | `nativewind` v4 (TailwindCSS for RN) |
| UI Primitives | AniUI component set in `components/ui/` (installed from aniui.dev; see `AGENTS.md`) plus feature components and shared cross-feature components in `components/shared/` |
| Icons | `@react-native-vector-icons/ionicons` |
| Bottom Sheets | `@gorhom/bottom-sheet` v5 |
| Animations | `react-native-reanimated` v4 |
| Gestures | `react-native-gesture-handler` |
| Localization | `i18next` + `react-i18next` (`en`, `id`) |
| ID Generation | `@paralleldrive/cuid2` (Generated in Service Layer) |
| Persistent Cache | `@react-native-async-storage/async-storage` (settings & sync state) |
| Secure Storage | `expo-secure-store` + `expo-crypto` (SHA-256 hashed PIN) |
| Biometrics | `expo-local-authentication` |
| Dev Tools | `expo-drizzle-studio-plugin` (in-app DB inspector) |

## Project Structure

```text
money-tracker/
├── app/                        # Expo Router screens & modals (incl. /wallets and /categories)
├── components/                 # Feature UI, AniUI primitives (ui/), and cross-feature shared UI (shared/)
├── db/                         # SQLite + Drizzle setup, schemas & seeds
├── hooks/                      # Custom React hooks (forms, app lock, etc.)
├── lib/                        # Utilities (i18n, currency, date formatting)
├── services/                   # Pure DB access, ledger, sync & secure PIN services
├── store/                      # Zustand stores
├── drizzle/                    # SQLite migrations
└── global.css                  # Tailwind base styles & Light/Dark theme tokens
```

## Database Setup

`db/client.ts` opens a **synchronous** SQLite database file `db.db` and wraps it with Drizzle ORM.

> **Database Integrity Requirement:** `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`, and `PRAGMA foreign_keys = ON;` **must** be executed synchronously (`execSync`) upon opening `db.db` before Drizzle/migrations run. `busy_timeout` prevents transient `SQLITE_BUSY` locks, and foreign-key enforcement is mandatory for `ON DELETE CASCADE` / `RESTRICT` rules to take effect in SQLite.

All monetary columns (`wallets.balance`, `wallets.initial_balance`, `transactions.amount`, `budgets.amount`) are stored as **whole IDR integers** (not cents/decimals).

```mermaid
erDiagram
    WALLETS ||--o{ TRANSACTIONS : "source (wallet_id)"
    WALLETS ||--o{ TRANSACTIONS : "target (target_wallet_id)"
    CATEGORIES ||--o{ TRANSACTIONS : "categorizes"
    CATEGORIES ||--o{ BUDGETS : "limits"

    WALLETS {
        string id PK
        string name
        string type
        string icon
        integer balance
        integer initial_balance
        integer created_at
        integer updated_at
    }

    CATEGORIES {
        string id PK
        string name
        string type
        string icon
        string color
        integer created_at
        integer updated_at
    }

    TRANSACTIONS {
        string id PK
        string wallet_id FK
        string target_wallet_id FK
        string category_id FK
        integer amount
        string type
        string notes
        integer transaction_date
        integer synced_at
        integer created_at
        integer updated_at
    }

    BUDGETS {
        string id PK
        string category_id FK
        integer amount
        string period
        integer start_date
        integer end_date
        integer created_at
        integer updated_at
    }

    TOMBSTONES {
        string id PK
        string table_name
        integer deleted_at
    }
```

## Key-Value & Secure Storage

While SQLite handles relational financial records, lightweight preferences and security secrets are strictly separated between **AsyncStorage** (non-secret preferences) and **SecureStore** (encrypted PIN hash).

> **Security Boundary:** Raw PINs are never persisted. Only the SHA-256 hash is stored in `expo-secure-store` under the key `app_pin_hash` (without `@` prefix, ensuring Android Keystore key-name compatibility in Expo SDK 54).

```mermaid
classDiagram
    namespace Local_Storage {
        class AsyncStorage {
            <<zustand-persist>>
            +settings-storage
        }
        class SecureStore {
            <<expo-secure-store>>
            +app_pin_hash
            +app_lock_cooldown
        }
    }

    class useSettingsStore {
        +string theme
        +string language
        +string displayCurrency
        +number exchangeRate
        +number lastRateUpdatedAt
        +boolean isAppLockEnabled
        +boolean hasCompletedOnboarding
        +boolean _hasHydrated
    }

    AsyncStorage "1" *-- "1" useSettingsStore : persists
    SecureStore "1" *-- "1" SecurePinService : encrypts PIN hash & cooldown
```

The SecureStore participant is the standalone function module `services/secure-pin.service.ts` (`setPin`/`hasPin`/`verifyPin`/`deletePin` plus cooldown getters/setters), not a service object. `store/useSyncStore.ts` (`sync-cache`, mock sync) is legacy code that the current Settings UI does not use.

## UI Design System

AniUI primitives live in `components/ui/` (`Text`, `Button`, `Card`, `BottomSheet`, `Calendar`, `ThemeProvider`, charts, etc.) and are composed — not forked — by feature components. Cross-feature components reused by more than one feature live in `components/shared/`: `ListRow` (flat rows with hairline separators), `EmptyState`, `SegmentedControl`, `MonthNavigator`, and the bottom-sheet date fields (`DateField`/`DateFieldSheet`). Dashboard balance is the flat `BalanceHeader` in `components/dashboard/`; Settings rows use `SettingRow` in `components/settings/`; the lock screen uses `PinDotsInput` in `components/app-lock/`. Supports `Light`, `Dark` (Obsidian & Emerald), and `System` modes via semantic CSS variables in `global.css`.

Root startup (`app/_layout.tsx`) already provides a database-loading surface and an error state with a retry action. *Decided 2026-12-16 (implementation pending):* polish it to a brand-consistent loading surface and a plain-language error state (retry + app version), hiding raw `error.message` from users. See [../todo/in-progress.md](../todo/in-progress.md).
